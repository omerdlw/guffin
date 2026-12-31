# Design

Guffin is drawn with [`@omerdlw/ui-sdk`](https://www.npmjs.com/package/@omerdlw/ui-sdk).
Its components, tokens and surface styles are the design system; this folder's
code only adds what a film diary needs beside them. The site is dark
only for now.

## 1. Where a part comes from

1. **The package has it:** import it from `@omerdlw/ui-sdk`. Button, Input,
   Textarea, Field, Select, Segmented, Switch, Rating, CodeInput, Avatar,
   Image, Carousel and Progress are never written again here. Its Tooltip is not
   used: a name shown under the pointer is `tipProps` (`primitives/tip`).
2. **Guffin needs it more than once:** it stands in `src/design/primitives` or
   `src/design/dock`, and is built from the package's components and tokens.
3. **One page needs it:** it stays in that feature.

| Guffin's own             | What it is                                           |
| :----------------------- | :--------------------------------------------------- |
| `primitives/rail`        | A row of posters, stills or people on Carousel       |
| `primitives/poster-grid` | Posters in rows: a person's work, what to watch next |
| `primitives/media-card`  | A poster with its link, fallback, tooltip and hold   |
| `primitives/backdrop`    | The projected picture behind a page                  |
| `primitives/toggle`      | A Button that stays pressed                          |
| `primitives/link`        | A link inside text, and a text button                |
| `primitives/skeleton`    | The shapes a loading frame is made of                |
| `primitives/tip-host`    | The one tooltip: posters, names and icon buttons     |
| `dock/`                  | Surfaces and headers                                 |

## 2. Switched on once

- `src/design/styles/index.css` imports `styles.css` of the package, then
  Guffin's own sheets.
- `src/app/root.tsx` puts `ui-dark` on `<html>` and nothing else on `<body>`.
  `styles/ambient.css` hands the picture's colours, as the framework writes them,
  to the page, its overlays and what is chosen.
- `src/app/root.tsx` also puts the corners on `<html>`. They all come from one
  number, `CORNER` in `src/design/tokens/shape.ts`: change it and every card,
  button, panel and the dock follow.

## 3. Tokens

Classes name a role of the package, never a raw value: `bg-ui-background`,
`text-ui-foreground`, `text-ui-foreground-muted`, `bg-ui-control`,
`border-ui-border`, `text-ui-primary`, `text-ui-rating`; `rounded-ui-xs` to
`-lg`; `h-ui-xs` to `-lg`; `text-ui-xs` to `-lg`. Above 16 px, use Guffin's own
steps from `styles/type.css`: `text-reading`, `text-title`, `text-lede`,
`text-heading`, `text-figure` and `text-display-sm` to `-xl`.

A line is `--hairline` wide, one device pixel on a dense screen: `ring-1`, `border`
and `divide-*` have it already, and a line drawn as a box takes `w-(--hairline)` or
`h-(--hairline)`. The dark theme's lines and control fills are set in
`styles/ambient.css`. A line at rest is `ui-border`, everywhere; `ui-border-strong` is for
what is hovered, focused or chosen.

A corner is a step of `CORNER` too. `rounded-ui-xs` to `-lg` go by the height of a
control, a capsule from half of it up. A picture goes by its width and is the same on
every page: `md`, which `MediaCard` has by itself, `sm` under 90 px and `xs` under 50. A
list's stack of posters is one card, so `md`. `rounded-shell`
is the dock and what floats like it, 12 px wider than `md`. What stands in the corner
of something else runs parallel to it, its corner less the room between: `rounded-row`
4 px inside a `md` panel, `rounded-tile` 8 px inside a `md` tile, and `nested()` for the
rest. `rounded-mark` and `rounded-hair` are for cells and bars. `rounded-full` is only
for what is round at any setting: an avatar, a dot, a thin line. Tailwind's own steps
are gone, and `tests/all.test.ts` fails on a corner written as a value.

Guffin adds three colours for what a member did, `watched`, `listed` and
`liked`, and the reading widths `max-w-measure` and `max-w-measure-narrow`
(`styles/base.css`). Values that TypeScript needs are in `src/design/tokens`.

There are four typefaces, and each has its place:

| Class         | Face       | Use                                           |
| :------------ | :--------- | :-------------------------------------------- |
| `font-sans`   | Geist      | The interface                                 |
| `font-serif`  | Newsreader | A tagline, a role under a film: a line or two |
| `font-zuume`  | Zuume      | Headlines and big figures; words in capitals  |
| `font-rating` | Ultra      | A film's certificate                          |

A paragraph, however literary (a synopsis, a biography, a review, an episode's
story), is set in `font-sans`: the serif tires the eye over more than two lines.

A page's headline comes from `headlineClass`, `marqueeClass` or, for a company,
`personNameClass`; a person's is `.person-name`. A section's comes from
`SECTION_TITLE`, and a small label, in spaced capitals, from `LABEL`. A new step also
goes in `TYPE_STEPS`, or `cn` takes it for a colour.

A film's or a series' page is told in chapters, `CHAPTERS_GAP` apart. Each opens
with `Chapter` (`primitives/chapter.tsx`): a Zuume headline on the left, its
number in `ui-primary`, its controls on the right. The cast and the seasons say
what they are by themselves and have a headline for screen readers alone. The
seasons (`series/seasons.tsx`, `styles/seasons.css`) are a carousel of posters, each
cut from the middle of its still. Under the pointer or on keyboard focus one opens
to the whole still: its number comes down to the foot with the facts and the overview
beside it, those after it move on at their own size, and the row moves back only as
far as the open one needs. A finger goes straight to the season. What a page has once and at
full width takes `BLEED_CLASS`, and a headline on such a band is `BAND_TITLE`.

A person's page is told the same way, but walks through a life. Their name stands
in the middle of the window as a whole (`styles/person.css`), with the portrait between
its two sides, wherever that is; on a narrow screen the portrait stands over it. Its place
is also in `motion/choreography/frame.ts`, which reckons it from the name and flies a photo there before the page is known: change both together. The ages
(`person/ages.tsx`, `motion/effects/ages.css`) show what they are known for, films and
series, the twelve best known at the most, one still at a time, with how old they were in very large figures; the year stands
there without a birthday or after a death. A still and its words go up with the page and
the title stays on the shelf at the top. The bars at the foot are those works and can
be dragged; all the others are in the chapters below. With fewer than three works the scene is left out. All that moves in it is a
function of the scroll (`motion/effects/ages.ts`), with no time of its own, and it holds
the page nowhere. While it runs, put no element in or out of the page: `:has()` rules
elsewhere have the whole page styled again for each.
Credits set their names in capitals, the label in `tracking-credit`. On a person's
page the label is on the left and the value against the right edge; under a film's
or a series' overview they are a grid across the page, each value under its label.

A member's page opens on their cover from edge to edge (`SIZES.wide`), with the avatar and
the name at its lower left. Its sections have quiet headlines in
`text-heading`, so that the name alone is in Zuume beside the figures, and how many films,
series and lists there are stands on the tabs. A way to a member is as between any two
pages (`motion/choreography/veil.ts`): the old one goes dark and the new one comes out of it.
The dock names the member from the press on (`features/account/ahead.ts`): first
what the pressed link says, then what the page knows. The tabs of one member stay on the page.

The feed is one column in the middle of the window, with a line down either side. From `xl` a second stands beside
it (`feed/side.tsx`): what friends watch, what is talked about, whom to follow. On a
narrower window the same sections stand between posts, as rows like any other. A post
about one film or series, without a picture of its own, shows a still from it.

Awards are no part of a page: they are read in the panel at the side
(`primitives/side-panel.tsx`), as a review's replies are, and the page makes room
for it. A film's or a series' hero opens it with its cup; a person's page from the
dock. There is one such panel: opening another closes the one before.

Two parts of these pages are drawn on the picture itself
(`styles/detail.css`): the gallery's screen fades into the page through a mask,
and a person's page closes on `closing-field`, the picture's own colour; a film's or a series' page does not. Small words over a picture are `ui-foreground`, not `ui-primary`,
which may be the picture's colour too.

A film that belongs to a collection has an arrow on each side of its name in the
hero (`features/title/movie/collection.tsx`), to the one before and the one after. The
first and the last have only one. Two fifths of that film's logo show faintly
right beside the name on the same side, smaller than the film's own; where there
is no room, on a phone, they are not there.

The arrows go along the collection as along a strip (`motion/choreography/reel.ts`): to
the next from right to left, back the other way, by the browser's buttons too. The faint
logo becomes the name, the name takes the place of the one on the other side, and light
from the side the new film comes from paints its picture over the old one, as on a film's
page: a pencil sketch ahead of it, paint behind it (`paint` in `motion/webgl/projector.ts`).
The names set off with the light and take as long, 2.618 s; going back, by the browser's
button, the light is drawn back to the side it came from, in 0.618 of that. The page never
goes dark, and the dock stands still. A film without a picture opens as from anywhere else.

A film's or a series' picture is cut for a narrow window where there is most to see and
not always in the middle (`shared/features/detail/focus.ts`, read on the server).

## 4. Surfaces

There is no glass: a surface is a fill, an edge and a shadow, and what floats
also blurs. `tokens/surface.ts` holds them:

| Name      | Use                                                 |
| :-------- | :-------------------------------------------------- |
| `PANE`    | What floats: the dock and all above it, a menu      |
| `PLATE`   | What lies on the page and does nothing when pressed |
| `CONTROL` | What can be pressed and is no package component     |
| `CHOSEN`  | The one that is on                                  |
| `WELL`    | A filled area inside a pane                         |

The `pane` utility in `styles/base.css` is the only filter there is, a blur by
`--blur-xs`. What lies on the page, the package's components included, is filled
dark enough to be read on a picture and filters nothing: a filter sees nothing
behind a parent that fades, so it would come on late as a page enters. Inside a
pane, group with a `WELL`.

What stands above the dock is made as the dock is: `PANE`, with its fill, edge,
shadow and blur. A package component there takes `OVER_SURFACE` from
`dock/header.tsx`; `pane` keeps its own fill over the one the component brings.

## 5. Motion

Pages time their motion in `theme.tsx` from `@/motion/choreography/pace`, whose
springs are the package's. Its components bring their own motion; a page does
not add to it. `data-scene-part` names what the choreography moves, since the
package keeps `data-part` for itself.

Every way from one page to another has a pace of its own, on a ladder of the golden ratio
(`PASSAGES` in `motion/core/passage.ts`, seconds out and in): between plain pages 1 and
2.618, a member 1 and 3.236, a title and its reviews or season 1 and 3.236, along a
collection 1 and 2.618, a person 1 and 4.236, a film or a series 1 and 4.6. That is the
time of the dark, the light and what is carried over.

What a page shows comes and goes by one fade, the same everywhere and in both directions:
1 s (`FADE_MS`), one curve, 5 px out of focus and back (`--fade-blur`), pictures too. Nothing
of a new page comes while it is still covered (`data-veiled`, `data-hand-light`). Where light paints the
hero (a film's, a series' or a person's page) the way in takes as long as the light and
starts with it (`--scene-fade`), so the page and its picture come into focus together;
going away is as quick as everywhere.

The browser's back button plays the way that led to the page from its end to its start
(`undoes` in `hand-off.ts`): the page on show goes by the page's fade, and the page before
comes by it, where it was left. A move with a course of its own has it mirrored (`mirrored`).
All of the way back takes `BACK` (0.618) of the time of the way there, cut at the golden
ratio between the two. No light runs over a page that is come back to from a person.
The forward button plays the way as a press does. Going back on a page that is still coming
in turns it round where it is.

A page goes as it came (`motion/choreography/focus.ts`): on the way there and back its
blocks go out of focus and out of sight before the dark closes.

A block goes out of focus as one (`motion/core/parts.ts`), with its words, pictures and
lines. Only a hero's backdrop is never blurred.

All that a hero's entrance does not bring comes in at once as the page opens, by the same
fade (`motion/effects/reveal.ts`; the styles bring the page the server sent). Nothing waits
to be scrolled to, and what is read after the page has opened is simply there. Nothing on a page moves as it comes in: no
slide, rise or scale. The scenes that follow the scroll keep their own moves
(`data-reveal="off"` keeps anything else as it is).

The page glides under the wheel and the keys (`@/motion/core/scroll`, on Lenis);
a finger and reduced motion keep the browser's own scroll. Move the page with
`scrollPage(top)` when it should glide there. `window.scrollTo` with `instant`
is for a page put up or gone back to, and stops a glide on its way. A scene with
places to stop at has a say in where a scroll by hand ends (`landPage`): it bends the
glide that is under way and never starts one against the hand.

The dock never moves around an empty shell. A view hangs from the shell's top
edge and rides with it, and one view gives way to the next while the shell
moves (`themes/dock.motion.ts`). A question on a surface (`useConfirm`) takes
the place of its last row instead of adding one. Spotlight's suggestions ride
with the top edge while its box keeps to the bottom, and the dock shrinks only
once they have settled (`features/spotlight/steady.tsx`).

Three scenes on a title's page follow the scroll. The gallery's screen opens like
a curtain (`motion/effects/curtain.css`). A row that runs past its edge fades
there until its end is reached (`edge-fade`). The reviews are a wall from one
edge of the window to the other (`features/title/shared/chorus`), uneven on purpose: no two
columns beside each other begin at one height or are as wide (`SHAPES`), and the headline
is a part of the first. It is made of the same cards as anywhere else, set smaller, with their likes, replies and spoiler notices. As a card
comes into view its text forms out of stars on a canvas hidden from screen
readers, and then the card shows its own; under reduced motion, or when the
keyboard gets there first, it is simply there. While the wall crosses the middle
of the window the dock offers "Popular" or "Recent" (`setReviewsSwitch`) in place
of its usual buttons.

## 6. Behaviour

What looks alike must also act alike.

- **Taking away.** What can be put back is done at once and offers "Undo" for eight seconds
  (`features/notifications/changes.ts` keeps it until then, and saves it if the page is
  left). What cannot be put back asks first, on the row it is about (`useConfirm`): a
  review, a list, a passkey, the account. Never both, and never neither.
- **Names.** An icon alone says what it is on hover and on focus:
  `tipProps(label, { kind: "control" })`, never `title`, together with its `aria-label`. In
  the header of a surface, a button that changes or removes everything there has its words
  written out (`text`).
- **After an error.** Say what did not work and give the way on, "Try again" (`action` on
  `SurfaceMessage`). A list already on show stays when it cannot be read again.
- **Shown on hover.** What a row shows under the pointer it also shows to the keyboard, and
  always to a finger (`ROW_REVEAL`).
- **The cursor.** Off for now, on trial (`ENABLED` in `motion/cursor/cursor.tsx`). It takes the shape of what it is on (`motion/cursor/resolve.ts`), with the
  same gap on every side and a curve round the same centre. A target that draws no shape of
  its own is framed by what is in it: the picture in its corner gives the curve, and what is
  only there to be hit is left out. Round words it is `RADIUS.xs`. Nothing has to be
  written for that; `cursorProps({ fit: "snug" })` is for neighbours that nearly touch.
  While the page scrolls it is gone, and it comes back once the page stops, the hand moves
  or something is pressed.
- **To a member and back.** The avatar that was pressed moves from the press on and never
  stops, jumps or doubles: its speed is kept when its place becomes known, and the page's own
  one stays hidden until the copy has landed (`disc.ts`). Coming back, the page is whole at
  once and does not open anew (`comesWhole`), as is any other page gone back to through
  the dark.
- **To a film or a series and back.** The poster is the slide in the projector (`slide.ts`):
  it goes to where the light is born, and the light goes through it before it paints the
  scene, by one measure (`frontAt`). Going back, wherever to, it is made of the light again. Under the light the scene also sets off a little out
  of focus and comes into it (`softAt`), as a page opened by itself does, a little gentler.
- **The dock on the way.** The card of the page to come stands in it from the press on, with
  the rows it will have (`AccountDockAhead`, `FrontDockAhead`), so its height changes once or
  not at all.
- **A draft kept for later.** Opened on another page than its own, it says what it is about on
  a button above the dock: a small poster and the name (`SurfaceSubject`). The surface itself
  has no title.
- **The shape of a surface.** Above the dock stands what it is about and
  what acts on the whole of it. A title
  is made as those actions are (`SurfaceHeaderSubject`); a person or an address, which needs a
  second line, has a card (`SurfaceHeaderCard`). The first row is even: the main thing in the middle, side
  choices as icons at its ends (`SurfaceEnds`, `SideButton`). A text box keeps its count inside
  (`TextBox`), tabs are as wide as the surface with the search behind an icon (`SurfaceTabs`),
  and there is one row of actions, at the foot. No box stands inside a box.
- **The day in the diary.** It is the day one got there, and it is never made up. An episode
  is marked as it is watched, so it starts out with today. A whole season or series is not
  watched in a day: it starts out without one, and the day it can be given is the day it was
  finished ("Finished 14 Aug"). The day can still be changed while the mark is the last one
  made. An episode that goes back to unwatched leaves the diary, though not what an earlier
  viewing wrote there, and "Undo" brings its day back. A film offers its release date only in its first year (`filmDays`). The diary's
  arrows step over months with nothing in them, and it counts episodes only when each has a
  day (`isCounted`).
- **Search.** The title most likely meant stands first as a wide still, with its name over a
  shade at the foot, and Enter opens it. That is so whenever its name fits the words and it
  has a still, unless a person is the better answer (`arrange`). Reviews and lists are about
  something else: they never keep it away, and come after films, series and people. Under it
  are the kinds with their counts, those without hits left out, and one list of all kinds in
  which every row says what it is. A row has a fill, with the corner of the field and the
  still, only while it is pointed at or chosen by keyboard. Three rows show and the rest
  scroll under the tabs; the still is as high as two rows.
- **Opening from a surface.** The surface stays until the page is there (`DockLink` with
  `onNavigated`), so that what was pressed is what leads there.
