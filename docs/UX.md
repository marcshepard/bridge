# UX guidelines

What a screen has to be like before it's released. Nobody reviews changes first, so whoever makes a
change checks it against this page. The styling and control rules (theme, MUI, which kind of button
for what) are in [AGENTS.md](../AGENTS.md), "Rules of the road", 9 to 14.

## The test

**Look at the screen as someone who has never used the app. Do they know what this page is for, and
what to do next?** They play bridge a little. They haven't read the help, and may never have played
duplicate.

## Words

- Short, and about what to do: "Import a game file and choose how you'll play."
- Say it once. If the heading or the button says it, don't repeat it in a sentence.
- No paragraph over 40 words outside the help. One or two short sentences is usual.
- Nothing about how the app is built: no names of libraries, engines, servers or file internals.
- Say "tap" on touch screens, and give only the steps for the device it's being read on.
- An error says what to do next, not just what went wrong.

## Where help goes

Put it where the question comes up, in the smallest place that works:

1. **A clearer label**, so no help is needed.
2. **One small line** under the control, when everyone needs it.
3. **A "?"** beside it (`HelpTip`), when some people need it: a term, how a number is worked out.
4. **A panel that opens in place** from a "?", for steps to follow while using the screen (getting a
   game file).
5. **A topic in Help** (`HelpDialog`), for how a whole part of the app works. Topics are closed until
   tapped, so the list fits a phone's screen. Most people only join a game, so what only its
   owner needs goes in the owner's topic, never mixed into the players' topics.

Help is always a "?", never a button beside the thing it explains: a button promises to do something.
In steps, put each control inside the step that says what it's for, and end with what to do next.

One "?" for one thing: don't put two on a screen that open the same help.

## Height on a phone

- A screen fits an ordinary phone (412 × 839) without scrolling. Bidding and playing always do: your
  hand and the buttons are on screen together.
- Only lists and reviews may scroll (the field, the bidding system, a finished board's review), with
  the main result first and the buttons fixed at the bottom.
- To make room: cut words, then empty space, then move detail behind a button. Never shrink the type
  or the tap areas.
- Nothing is added above a game's screen (banners, tips). They belong on Home.

## The same everywhere

- Use the controls in `ui/controls/`. A new one is for something none of them does.
- The same thing has the same name on every screen, in the help and in the menu.
- Dialogs open as `SheetDialog`: title and ✕ at the top, actions at the bottom, dismiss (grey text)
  to the left of the main action (filled).

## Read it cold

The checks below measure a screen; they can't tell whether it makes sense. So before releasing, look at
each changed screen's screenshot as if you had no idea how it was built, and go through it control by
control. Using only the words on the screen, answer:

1. **What is this for?** Why would I want it, and why is it here?
2. **What happens when I use it?** Would its label alone tell me? "Open the results page" doesn't say
   whose or why; "Open the Dec 22 results" does.
3. **What do I do next?** Every set of steps ends with the person having what they came for, not with
   "come back here".
4. **Is it the kind of control people expect here**, and the kind the rest of the app uses for this?
5. **Does it say where I do this?** In a step that leaves the app, "There, press Ctrl+S".

If any answer comes from knowing the design, the screen is wrong: change the screen, not the
explanation. Do it for the state a newcomer sees first, and after each tap.

A symbol in a sentence ("tap ⋮") is an icon (`ButtonPicture`), never a character: our font lacks most of
them, so each device draws its own. Text that only just fits a line will wrap on someone's phone:
shorten it.

**Instructions about something that isn't ours** (a browser, a phone, another site) are facts to check,
not to remember. Go through each device we support: iPhone and iPad (Safari), Android (Chrome), Windows
(Chrome, Edge), Mac (Safari, Chrome), and on phones both in a browser tab and as the installed app,
where links to other sites open in a cut-down browser inside it. Find their documentation or a real example for each, show each
person only their own steps, and prefer making the app accept anything over asking people to pick the
right option. Tell Marc plainly what couldn't be checked.

## Before releasing a change

`npm run e2e` in `frontend/` plays the app in a browser on three screen sizes, with up to four
devices at a table. It fails for: sideways scrolling, a phone screen that scrolls without a reason
given, anything to tap under 44px or without a name, two main buttons, a paragraph that's too long,
words about how the app is built, and any crash. A new screen, or a new step in one, gets added to
the play-throughs (`checkScreen` in `frontend/e2e/`).

It can't judge the rest, so look at its screenshots (`frontend/test-results/screens/`) of every screen
the change touches, on the phone and the computer:

- Does it pass the test at the top of this page?
- Can any words go?
- Does it look like the screens around it?
- Does it work in dark mode, with long names, and when there's nothing to show yet?
