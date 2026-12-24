// How the app works, for someone who has never used it (or played duplicate). Opened from the help
// buttons. Keep it in step with what the app actually does (see AGENTS.md).

import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { Accordion, AccordionDetails, AccordionSummary, Box, Link, Typography } from "@mui/material";
import type { ReactNode } from "react";
import { ButtonPicture } from "../controls/ButtonPicture";
import { SheetDialog } from "../controls/SheetDialog";
import { SafariShareStep } from "./SafariShareStep";

/** Where feedback about the app goes (the help's "Send feedback"). */
const FEEDBACK_EMAIL = "navia.apps@gmail.com";

const LEARN_MORE = "https://en.wikipedia.org/wiki/Duplicate_bridge#Scoring";

/** One topic, closed until it's tapped, so the help opens as a list that fits a phone's screen. */
function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Accordion disableGutters elevation={0} square slotProps={{ transition: { unmountOnExit: true }, heading: { component: "h3" } }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0, minHeight: (t) => t.spacing(5.5), "& .MuiAccordionSummary-content": { my: 0.5 } }}>
        <Typography component="span">{title}</Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0 }}>{children}</AccordionDetails>
    </Accordion>
  );
}

/** Paragraphs and lists with even gaps, so the topics are only words. */
const Text = ({ children }: { children: ReactNode }) => <Typography sx={{ mb: 1 }}>{children}</Typography>;
const SubHeading = ({ children }: { children: ReactNode }) => (
  <Typography variant="subtitle2" component="h4" sx={{ mt: 1.5, mb: 0.5 }}>
    {children}
  </Typography>
);
const List = ({ steps = false, children }: { steps?: boolean; children: ReactNode }) => (
  <Box component={steps ? "ol" : "ul"} sx={{ m: 0, mb: 1, pl: 2.5, display: "grid", gap: 1 }}>
    {children}
  </Box>
);

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <SheetDialog open={open} title="How it works" onClose={onClose}>
      <Typography>
        Four of you replay the boards from an old duplicate game. After each one, see how you did against everyone
        who played it then.
      </Typography>

      {/* Most people only join, so what only the owner needs is kept out of their way, in a topic of its own. */}
      <Topic title="Joining a game">
        <List steps>
          <li>
            Open the link you were sent. Or tap <strong>Join a game</strong> and type the code.
          </li>
          <li>Wait for the person who started the game, its owner, to begin.</li>
          <li>
            Bid and play each board, with real cards or on your screen. The owner moves everyone on to the next one.
          </li>
        </List>
      </Topic>

      <Topic title="Starting and running a game">
        <Text>If you start the game, you're its owner.</Text>
        <List steps>
          <li>
            Tap <strong>Start a game</strong>. Import the boards (the <strong>?</strong> there shows how) and choose
            real cards or online.
          </li>
          <li>Share the join code with the others.</li>
          <li>
            When all four are in, set who sits where and tap <strong>Start game</strong>.
          </li>
          <li>
            With real cards, tap <strong>Enter the contract</strong> after the bidding and{" "}
            <strong>Enter the result</strong> after the play.
          </li>
          <li>
            Tap <strong>Next board</strong> to move everyone on.
          </li>
        </List>
        <SubHeading>Short of players?</SubHeading>
        <List>
          <li>
            <strong>Online:</strong> tap <strong>Add a bot</strong>. Your device plays for the bots, so keep it open. A
            friend can take a bot's seat later with the join code.
          </li>
          <li>
            <strong>Real cards:</strong> for someone without the app, tap <strong>Add a player without the app</strong>,
            and <strong>Print hand records</strong> to give them their hands.
          </li>
        </List>
        <SubHeading>During the game</SubHeading>
        <List>
          <li>
            <strong>Fix a result:</strong> tap <strong>Correct</strong> beside it. For an earlier board, tap the running
            tally at the top right, then the board.
          </li>
          <li>
            <strong>Skip a board:</strong> tap the board at the top left, then <strong>Skip board</strong>. It won't
            count in the score.
          </li>
          <li>
            <strong>Change partners</strong> in an online game: after a board, tap <strong>New partners</strong>. Everyone
            joins the new game, you choose the seats, and the boards carry on.
          </li>
        </List>
      </Topic>

      <Topic title="Playing with real cards">
        <Text>
          Take the 13 cards on your screen out of your own deck, then bid and play as usual. The owner enters the contract
          and the result, and everyone sees how you did.
        </Text>
      </Topic>

      <Topic title="Bidding online">
        <List>
          <li>
            On your turn, tap a level and a suit, or <strong>Pass</strong>, <strong>X</strong> (double) or{" "}
            <strong>XX</strong> (redouble). Then tap <strong>Submit</strong>. A bid can't be taken back.
          </li>
          <li>Above Submit is what your bid would tell partner. Pick another bid to compare.</li>
          <li>
            Tap any bid in the auction to see what it means. During the play, tap the contract at the top left to see
            the auction again.
          </li>
          <li>
            <strong>To bid with one tap,</strong> tap your initial at the top right and turn off{" "}
            <strong>Confirm bids</strong>. You won't see what a bid means before you make it.
          </li>
        </List>
      </Topic>

      <Topic title="Playing the cards online">
        <List>
          <li>
            <strong>To play a card,</strong> swipe it towards the table. Or tap it, then tap <strong>Play</strong>. A
            card can't be taken back.
          </li>
          <li>Greyed-out cards can't be played now: you have to follow suit.</li>
          <li>
            <strong>Declarer</strong> plays dummy's cards too. If your bot partner is declarer, you play both hands.
          </li>
          <li>
            <strong>To see the last trick,</strong> tap the small pile of cards. Tap it again to go on.
          </li>
          <li>
            <strong>To claim,</strong> tap <strong>Claim</strong> and say how many of the remaining tricks your side
            will take. Your cards are shown, and your opponents accept or play on.
          </li>
          <li>
            <strong>If you're dummy,</strong> tap <strong>Show hand</strong> to look at partner's cards.
          </li>
        </List>
      </Topic>

      <Topic title="Practice with bots">
        <Text>You sit South. Your partner and opponents are bots.</Text>
        <List>
          <li>
            <strong>Random deals</strong> are dealt fresh, so there's nobody to compare with. <strong>Import a game</strong>{" "}
            compares you with everyone who played it.
          </li>
          <li>
            <strong>Bidding only</strong> skips the play, and scores your contract as if everyone played it perfectly.
          </li>
          <li>
            <strong>Bot hints:</strong> a ✓ tells you when the bot would make the bid or play the card you've picked.
            Tap <strong>Bot's bid</strong> to see its choice.
          </li>
          <li>
            <strong>Replay board</strong> starts the same board again. The new result replaces the old one.
          </li>
        </List>
      </Topic>

      <Topic title="Your bidding system">
        <Text>
          Tell the app how you bid, so that your bot partner bids the same way, and the hints and reviews judge your bids
          fairly. Tap your initial at the top right, then <strong>Bidding system</strong>.
        </Text>
        <List>
          <li>
            Not sure? Keep <strong>SAYC</strong> (Standard American, what most clubs teach) and <strong>Basic</strong>.
          </li>
          <li>
            Learned something new? Turn it on under <strong>Add more</strong>. Tap its name to see what it means.
          </li>
          <li>
            Partners share one system: the owner's on their side, and on the other side the first to join. The app
            tells you if you're using your partner's.
          </li>
          <li>Changes apply from your next game.</li>
        </List>
      </Topic>

      <Topic title="The bidding review">
        <Text>After a board, tap any bid to see what it meant, and what the bot would have bid with your hand.</Text>
        <List>
          <li>
            <strong>≠</strong> marks a bid of yours that the bot would have made differently. It isn't always wrong:
            good players disagree too.
          </li>
          <li>
            <strong>HCP</strong> are high-card points: ace 4, king 3, queen 2, jack 1. <strong>Points</strong> include a
            little extra for a long suit or a fit.
          </li>
          <li>
            <strong>Alerted</strong> means the bid doesn't promise the suit it names, like Stayman.
          </li>
          <li>
            <strong>Judgment call</strong> means the bot weighed its choices instead of following a rule.
          </li>
        </List>
      </Topic>

      <Topic title="The play review">
        <Text>
          After a board played online, open the <strong>Play</strong> tab. Tap a trick, then a card in it. You see how
          your cards compared with the others you could have played, and why a bot played its card.
        </Text>
        <List>
          <li>
            <strong>✗ Mistake:</strong> another card was clearly better.
          </li>
          <li>
            <strong>≈ Close call:</strong> another card was a little better.
          </li>
          <li>
            <strong>? Unlucky:</strong> the right card, but it cost a trick this time.
          </li>
        </List>
        <Text>
          You're judged on what you could know, not on where the cards turned out to be. The review tries your cards on
          many deals that fit the bidding and the play so far. Tap <strong>Details</strong> for the figures.
        </Text>
      </Topic>

      <Topic title="How scoring works">
        <Text>
          Your board gets the usual bridge score. What counts is how it compares with the <strong>field</strong>: the
          pairs who played the same cards in the original game.
        </Text>
        <Text>
          Your <strong>matchpoint %</strong> is the share of them you beat. A tie counts as half.
        </Text>
        <Box sx={{ bgcolor: "action.hover", borderRadius: 1, p: 2, mb: 1 }}>
          <Typography variant="subtitle2" component="p" sx={{ mb: 0.5 }}>
            Example
          </Typography>
          <Typography variant="body2">
            You make 4♠ for +420. Of 100 pairs, 60 scored less and 20 scored the same. You get (60 + 10) ÷ 100 ={" "}
            <strong>70%</strong>, and your opponents get 30%.
          </Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>
            Your <strong>net</strong> is your % minus theirs: 70 − 30 = <strong>+40</strong>. The running tally at the top
            right adds up your nets. Above zero, you're beating the field.
          </Typography>
        </Box>
        <Text>
          <strong>IMPs</strong> are the scoring used in team games. Matchpoints count how many pairs you beat; IMPs
          measure by how much. You're compared with the field's average: 100 points better is 3 IMPs, and 400 is 9.
        </Text>
        <Text>
          Tap <strong>Matchpoints</strong> on a result to see what everyone scored, or <strong>Score</strong> to see how
          yours adds up.{" "}
          <Link href={LEARN_MORE} target="_blank" rel="noopener noreferrer">
            Learn more about duplicate scoring
          </Link>
          .
        </Text>
      </Topic>

      <Topic title="Double dummy and the optimal contract">
        <Text>
          <strong>Double dummy</strong> is what each contract makes when everyone can see all four hands and plays
          perfectly. Real players can't, so it's a guide to what was possible.
        </Text>
        <Text>
          The <strong>optimal contract</strong> (or par) is the one where neither side gains by bidding on. Tap it on a
          result to see what each side could make.
        </Text>
        <Text>
          For example, <strong>+100: 3♣× by E/W, −1</strong>: North–South could make 2NT for +120, so East–West do better to go one
          down in 3♣ doubled.
        </Text>
      </Topic>

      <Topic title="Swapping a player or device">
        <Text>Someone has to leave, or your battery is dying? Another person or device can take over the seat.</Text>
        <List steps>
          <li>
            Get the join code: anyone playing can tap the board at the top left to see it.
          </li>
          <li>
            On the new device, tap <strong>Join a game</strong> and type the code.
          </li>
          <li>
            Pick the seat to take over, and tap <strong>Join as replacement</strong>. Someone at the table allows it.
          </li>
        </List>
      </Topic>

      <Topic title="Leaving and coming back">
        <Text>
          Tap <strong>Bridge Replay</strong> at the top left to go Home. Your seat is kept: tap <strong>Resume</strong>{" "}
          there to go back. You can always return with the join code too.
        </Text>
        <Text>
          If someone loses their connection, a crossed-out cloud shows by their name. The app reconnects by itself and
          catches up.
        </Text>
        <Text>
          For your past scores, tap your initial at the top right, then <strong>Your games</strong>.
        </Text>
      </Topic>

      <Topic title="Put it on your home screen">
        <Text>It then opens full screen, like any other app.</Text>
        <List>
          <li>
            <strong>Android (Chrome):</strong> tap <ButtonPicture of="menu" />, then <strong>Install app</strong> or{" "}
            <strong>Add to Home screen</strong>.
          </li>
          <li>
            <strong>iPhone or iPad (Safari).</strong> <SafariShareStep /> Then tap <strong>Add to Home Screen</strong>, turn
            on <strong>Open as Web App</strong> if you see it, and tap <strong>Add</strong>.
          </li>
          <li>
            <strong>Computer (Chrome or Edge):</strong> click the install icon at the right of the address bar.
          </li>
        </List>
      </Topic>

      <Topic title="Questions, ideas and credits">
        <Text>
          <Link href={`mailto:${FEEDBACK_EMAIL}?subject=Bridge%20Replay%20feedback`}>Send feedback</Link> to{" "}
          {FEEDBACK_EMAIL}. Problems, suggestions and "this confused me" are all welcome.
        </Text>
        <Text>The bots bid with EPBot, by Edward Piwowar, used with his permission.</Text>
      </Topic>
    </SheetDialog>
  );
}
