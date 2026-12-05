# The Ghana Table · Reference journey 01
## Party Jollof: from a shared link to an interrupted cook

These are unretouched 390 × 844 mobile-web browser captures of [the recipe-specific share draft](https://github.com/elorm-infra/va-dunu/pull/101/commits/02b6c94b1509545589fd641404f0ccdc58d7f177). They show what was observed in a warm, isolated browser session, not iPhone or Android hardware or a live messaging preview.

| 01 · Receive the link | 02 · Start cooking | 03 · Return offline |
| --- | --- | --- |
| ![Cream fallback page with The Ghana Table masthead, Party Jollof title, and Open the recipe link](party-jollof-recipient.jpg) | ![Party Jollof first cooking step, ready timer at 15 minutes, and a red Next step button](party-jollof-first-step.jpg) | ![Same Party Jollof step after an offline reload, with the timer still running at 13 minutes 30 seconds](party-jollof-offline-resume.jpg) |
| **Identity, not a sales page.** Raw HTML offers a dish title and photo for previews. The browser opens the exact recipe. With JavaScript off, the screen shown still offers a keyboard-accessible link. This is not a screenshot of Messages. | **Get out of the cook's way.** The instruction is above the fold. Next step is the one filled red action. The checklist and voice controls stay collapsed; the timer can be started without leaving the step. | **Continue, don't make the cook reconstruct it.** After starting at 15:00, checking an ingredient, simulating 90 seconds and cutting both browser and server network, Resume returned to Step 1 of 5 at 13:30. Reopening the checklist confirmed the mark survived. |

## Transfer test: Goat Light Soup

![Light Soup first cooking step after offline reload, showing the goat-specific instruction and a running timer at 13 minutes 30 seconds](light-soup-offline-resume.jpg)

Apply the same checks without a second layout. Its own shared link opened **Light Soup (Nkrakra)**, not Jollof. The first instruction was visible without scrolling and stayed specific to the dish: **Steam-braise the seasoned goat first.** The same interruption recovered Step 1 of 4, the checked ingredient, and the timer from **15:00 to 13:30**. The structure transferred; the content did not become generic.

**Still open:** Real share previews, text scaling, screen-reader and lock-screen behavior on physical phones; uncoached kitchen runs for both recipes. These captures establish browser behavior only. A second contributor should use this reference to review or improve another recipe without a verbal handoff, and record where the guide was insufficient.
