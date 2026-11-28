// Trial: EPBot bids deals and writes the auctions as JSON for prototypes/epbot/score.ts.
//
//   dotnet run -- <deals.json> <out.json> [--all-bid] [--system sayc|21gf]
//
// <deals.json>: the harness's set cache (frontend/bench/.cache/quick.json) or a plain array of
// { id, dealer: "N"|"E"|"S"|"W", vul: "None"|"NS"|"EW"|"Both", pbn: "N:AKQ.xx.xx.xx ..." }.
// By default East–West pass throughout, as in the harness's stage 1; --all-bid lets them bid.

using System.Text.Json;
using System.Text.Json.Nodes;
using EPBotNET;

const string SEATS = "NESW";
const string STRAINS = "CDHSN";

var files = args.Where(a => !a.StartsWith("--")).ToArray();
bool allBid = args.Contains("--all-bid");
int sysIdx = Array.IndexOf(args, "--system");
int system = sysIdx >= 0 && sysIdx + 1 < args.Length && args[sysIdx + 1] == "21gf" ? 0 : 1; // 0 = 2/1 GF, 1 = SAYC

// --serve: one call at a time, for prototypes/epbot/match.ts. Each stdin line is
// { pbn, dealer, vul, calls: ["1S","PASS",...], seat }: the seat to call, seeing only its own hand
// and the auction so far. Each reply line is { call, meaning }.
if (args.Contains("--serve"))
{
    string? line;
    while ((line = Console.ReadLine()) != null)
    {
        if (line.Length == 0) continue;
        var q = JsonNode.Parse(line)!;
        int d = SEATS.IndexOf((string)q["dealer"]!);
        int seat = SEATS.IndexOf((string)q["seat"]!);
        var ps = Players((string)q["pbn"]!, d, Vul((string)q["vul"]!));
        int at = d;
        foreach (var c in q["calls"]!.AsArray()) { ps[seat].set_bid(at, FromCode((string)c!)); at = (at + 1) % 4; }
        int call = ps[seat].get_bid();
        ps[seat].set_bid(seat, call);
        Console.WriteLine(new JsonObject { ["call"] = Code(call), ["meaning"] = Meaning(ps[seat], seat) }.ToJsonString());
    }
    return 0;
}

if (files.Length < 2) { Console.Error.WriteLine("usage: <deals.json> <out.json> [--all-bid] [--system sayc|21gf] | --serve | --review"); return 1; }
var root = JsonNode.Parse(File.ReadAllText(files[0]))!;
var deals = (root is JsonArray arr ? arr : root["deals"]!.AsArray()).Select(d => d!).ToList();

static string Code(int bid) => bid switch
{
    0 => "PASS", 1 => "X", 2 => "XX",
    _ => $"{bid / 5}{(bid % 5 == 4 ? "NT" : STRAINS[bid % 5].ToString())}",
};
static int Vul(string v) => v switch { "None" => 0, "EW" => 1, "NS" => 2, "Both" => 3, _ => throw new Exception($"vul {v}") };

// --review: boards from review.ts. For each, EPBot's call at the reported point given the real
// auction before it, then EPBot bidding the whole board with all four seats.
if (args.Contains("--review"))
{
    var reviews = new JsonArray();
    foreach (var b in deals)
    {
        var real = b["calls"]!.AsArray().Select(c => FromCode((string)c!)).ToList();
        int reported = (int)b["reported"]!;
        int dealerR = SEATS.IndexOf((string)b["dealer"]!);
        var ps = Players((string)b["pbn"]!, dealerR, Vul((string)b["vul"]!));
        int at = dealerR;
        for (int k = 0; k < reported; k++) { foreach (var p in ps) p.set_bid(at, real[k]); at = (at + 1) % 4; }
        int call = ps[at].get_bid();
        foreach (var p in ps) p.set_bid(at, call); // the meaning is read once the call is made
        var (calls, meanings) = Bid(Players((string)b["pbn"]!, dealerR, Vul((string)b["vul"]!)), dealerR, true);
        reviews.Add(new JsonObject { ["id"] = (int)b["id"]!, ["call"] = Code(call), ["meaning"] = Meaning(ps[at], at), ["calls"] = calls, ["meanings"] = meanings });
    }
    File.WriteAllText(files[1], reviews.ToJsonString());
    Console.Error.WriteLine($"{reviews.Count} reported calls bid by EPBot");
    return 0;
}

var output = new JsonArray();
var watch = System.Diagnostics.Stopwatch.StartNew();
int n = 0;
foreach (var deal in deals)
{
    int dealer = SEATS.IndexOf((string)deal["dealer"]!);
    var (calls, meanings) = Bid(Players((string)deal["pbn"]!, dealer, Vul((string)deal["vul"]!)), dealer, allBid);
    output.Add(new JsonObject { ["id"] = (int)deal["id"]!, ["calls"] = calls, ["meanings"] = meanings });
    if (++n % 100 == 0) Console.Error.WriteLine($"{n} deals, {watch.ElapsedMilliseconds} ms");
}
File.WriteAllText(files[1], output.ToJsonString(new JsonSerializerOptions { WriteIndented = false }));
Console.Error.WriteLine($"{n} deals in {watch.ElapsedMilliseconds} ms ({(double)watch.ElapsedMilliseconds / Math.Max(n, 1):F1} ms a deal)");
return 0;

static int FromCode(string c) => c switch
{
    "PASS" => 0, "X" => 1, "XX" => 2,
    _ => (c[0] - '0') * 5 + "CDHSN".IndexOf(c[1]),
};

// One EPBot per seat, each seeing only its own hand.
EPBot[] Players(string pbn, int dealer, int vul)
{
    int first = SEATS.IndexOf(pbn[0]);
    var handTexts = pbn[2..].Split(' ');
    var players = new EPBot[4];
    for (int i = 0; i < 4; i++)
    {
        int seat = (first + i) % 4;
        var suits = handTexts[i].Split('.'); // S.H.D.C
        var bySuit = new[] { suits[3], suits[2], suits[1], suits[0] }; // EPBot wants C, D, H, S
        var p = new EPBot();
        p.new_hand(seat, ref bySuit, dealer, vul);
        p.scoring = 1; // IMPs, as the harness measures
        p.set_system_type(0, system);
        p.set_system_type(1, system);
        players[seat] = p;
    }
    return players;
}

static string Meaning(EPBot p, int pos)
{
    string m = p.get_info_meaning(pos) ?? "";
    return p.get_info_alerting(pos) ? "(alert) " + m : m;
}

// The whole auction; with everyoneBids false, East–West pass throughout.
(JsonArray, JsonArray) Bid(EPBot[] players, int dealer, bool everyoneBids)
{
    var calls = new JsonArray();
    var meanings = new JsonArray();
    int pos = dealer, passes = 0;
    bool anyBid = false;
    for (int k = 0; k < 60; k++)
    {
        bool silent = !everyoneBids && pos % 2 == 1;
        int bid = silent ? 0 : players[pos].get_bid();
        for (int j = 0; j < 4; j++) players[j].set_bid(pos, bid);
        calls.Add(Code(bid));
        meanings.Add(silent ? "the opponents are silent in this test" : Meaning(players[pos], pos));
        if (bid == 0) { passes++; if (passes == 4 || (passes == 3 && anyBid)) break; }
        else { passes = 0; if (bid > 2) anyBid = true; }
        pos = (pos + 1) % 4;
    }
    return (calls, meanings);
}
