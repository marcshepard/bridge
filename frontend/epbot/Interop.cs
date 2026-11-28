// Our JavaScript interface to EPBot (EPBotNET.dll, Edward Piwowar's bidding engine, from
// https://github.com/EdwardPiwowar/BBA; redistributed with his permission). One exported call,
// Run(op, json), so the TypeScript side (src/epbot/) owns the shapes; see src/epbot/engine.ts.
//
// Every request rebuilds the players from scratch and replays the auction: EPBot is fast enough
// (a call is about a millisecond), and nothing is kept between requests, so answers are repeatable.
//
// Conventions in EPBot's numbering: seats 0–3 are N E S W; suits 0–3 are clubs to spades; a call is
// 0 pass, 1 double, 2 redouble, else level * 5 + strain (4 is notrump); "system 0" is North–South's
// card and "system 1" East–West's.

using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text.Json.Nodes;
using EPBotNET;

[SupportedOSPlatform("browser")]
public static partial class Interop
{
    const string SEATS = "NESW";
    const string STRAINS = "CDHSN";

    /// <summary>
    /// op "bid": { seat, hand, dealer, vul, calls, ns, ew, scoring } → the bot's call for seat.
    /// op "review": { hands, dealer, vul, calls, ns, ew, scoring } → each call read, with what the
    ///   bidding had shown before it and what the bot holding that seat's hand would have bid.
    /// op "read": { seat, hand, dealer, vul, calls, ns, ew, scoring } → each call as seat reads it,
    ///   and what every hand has shown at the end.
    /// op "conventions": { system } → every convention EPBot knows, and whether it's on by default.
    /// </summary>
    [JSExport]
    public static string Run(string op, string json)
    {
        try
        {
            var q = JsonNode.Parse(json)!;
            JsonNode result = op switch
            {
                "bid" => Bid(q),
                "review" => Review(q),
                "read" => Read(q),
                "conventions" => Conventions(q),
                _ => throw new ArgumentException($"unknown op {op}"),
            };
            return new JsonObject { ["ok"] = result }.ToJsonString();
        }
        catch (Exception e)
        {
            return new JsonObject { ["error"] = e.Message }.ToJsonString();
        }
    }

    static JsonNode Bid(JsonNode q)
    {
        int seat = Seat(q["seat"]);
        var p = Player(q, seat, (string)q["hand"]!);
        var calls = Calls(q);
        Replay(p, q, calls.Length);
        int call = p.get_bid();
        p.set_bid(Pos(q, calls.Length), call, "");
        return Info(p, seat, call);
    }

    static JsonNode Read(JsonNode q)
    {
        int seat = Seat(q["seat"]);
        var p = Player(q, seat, (string)q["hand"]!);
        var calls = Calls(q);
        var read = new JsonArray();
        for (int i = 0; i < calls.Length; i++)
        {
            int at = Pos(q, i);
            p.set_bid(at, calls[i], "");
            read.Add((JsonNode)Info(p, at, calls[i]));
        }
        return new JsonObject { ["calls"] = read, ["shown"] = AllShown(p) };
    }

    static JsonNode Review(JsonNode q)
    {
        var hands = q["hands"]!.AsArray().Select(h => (string)h!).ToArray(); // N E S W
        var calls = Calls(q);
        var out_ = new JsonArray();
        for (int i = 0; i < calls.Length; i++)
        {
            int at = Pos(q, i);
            // The call as made, read by its maker's own player.
            var p = Player(q, at, hands[at]);
            Replay(p, q, i);
            var before = AllShown(p);
            p.set_bid(at, calls[i], "");
            var made = Info(p, at, calls[i]);
            // What the bot would have bid here, on a player of its own (asking get_bid changes what
            // the player believes, so it isn't asked of the one that reads the call as made).
            var b = Player(q, at, hands[at]);
            Replay(b, q, i);
            int botCall = b.get_bid();
            b.set_bid(at, botCall, "");
            out_.Add((JsonNode)new JsonObject { ["made"] = made, ["before"] = before, ["bot"] = Info(b, at, botCall) });
        }
        return out_;
    }

    static JsonNode Conventions(JsonNode q)
    {
        var p = new EPBot();
        var h = new[] { "AKQ", "AKQ", "AKQ", "AKQJ" };
        p.new_hand(0, ref h, 0, 0, false, false);
        p.set_system_type(0, (int)q["system"]!);
        var list = new JsonArray();
        for (int i = 0; i < 256; i++)
        {
            string name;
            try { name = p.get_convention_name(i); } catch { continue; }
            if (string.IsNullOrEmpty(name) || name == "Not defined") continue;
            list.Add((JsonNode)new JsonObject { ["name"] = name, ["on"] = p.get_conventions(0, name) });
        }
        return list;
    }

    // ---- Helpers ---------------------------------------------------------------------------------

    static int Seat(JsonNode? s) => SEATS.IndexOf((string)s!);

    /// <summary>The seat that makes call number i.</summary>
    static int Pos(JsonNode q, int i) => (Seat(q["dealer"]) + i) % 4;

    static int[] Calls(JsonNode q) => q["calls"]!.AsArray().Select(c => FromCode((string)c!)).ToArray();

    /// <summary>A player for seat, holding hand (PBN order: spades first), with both sides' cards.</summary>
    static EPBot Player(JsonNode q, int seat, string hand)
    {
        var s = hand.Split('.');
        var bySuit = new[] { s[3], s[2], s[1], s[0] };
        var p = new EPBot();
        p.new_hand(seat, ref bySuit, Seat(q["dealer"]), Vul((string)q["vul"]!), false, false);
        p.scoring = (string?)q["scoring"] == "matchpoints" ? 0 : 1;
        Card(p, 0, q["ns"]);
        Card(p, 1, q["ew"]);
        return p;
    }

    /// <summary>A side's card: the system first, then the conventions changed from its defaults.</summary>
    static void Card(EPBot p, int side, JsonNode? card)
    {
        if (card is null) { p.set_system_type(side, 1); return; }
        p.set_system_type(side, (int)card["system"]!);
        if (card["conventions"] is JsonObject conv)
            foreach (var (name, on) in conv) p.set_conventions(side, name, (bool)on!);
    }

    static void Replay(EPBot p, JsonNode q, int count)
    {
        var calls = Calls(q);
        for (int i = 0; i < count; i++) p.set_bid(Pos(q, i), calls[i], "");
    }

    /// <summary>A call as read after it's made: its meaning, and what its maker has shown so far.</summary>
    static JsonObject Info(EPBot p, int pos, int call) => new()
    {
        ["call"] = Code(call),
        ["meaning"] = p.get_info_meaning(pos) ?? "",
        ["alert"] = p.get_info_alerting(pos),
        ["shown"] = Shown(p, pos),
    };

    static JsonArray AllShown(EPBot p) => new(Enumerable.Range(0, 4).Select(s => (JsonNode)Shown(p, s)).ToArray());

    /// <summary>
    /// What the auction has shown about a seat (public information, positions 0–3): total points and
    /// suit lengths, clubs to spades. Feature 402–403 is EPBot's range of total points.
    /// </summary>
    static JsonObject Shown(EPBot p, int pos)
    {
        var f = p.get_info_feature(pos);
        return new JsonObject
        {
            ["points"] = new JsonArray(f[402], f[403]),
            ["min"] = new JsonArray(p.get_info_min_length(pos).Take(4).Select(x => (JsonNode)x).ToArray()),
            ["max"] = new JsonArray(p.get_info_max_length(pos).Take(4).Select(x => (JsonNode)x).ToArray()),
        };
    }

    static int Vul(string v) => v switch { "None" => 0, "EW" => 1, "NS" => 2, "Both" => 3, _ => throw new ArgumentException($"vulnerability {v}") };

    static string Code(int bid) => bid switch
    {
        0 => "PASS", 1 => "X", 2 => "XX",
        _ => $"{bid / 5}{(bid % 5 == 4 ? "NT" : STRAINS[bid % 5].ToString())}",
    };

    static int FromCode(string c) => c switch
    {
        "PASS" => 0, "X" => 1, "XX" => 2,
        _ => (c[0] - '0') * 5 + STRAINS.IndexOf(c[1]),
    };
}

public static class Program
{
    public static void Main() { }
}
