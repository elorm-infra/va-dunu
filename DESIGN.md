# Designing Va Dunu

**Make Ghanaian food irresistible to discover, clear to cook, and dependable to get to the table.**

The Ghana Table should feel like a magazine worth keeping until someone starts cooking. Then it should feel like the best tool in the kitchen. When someone else is bringing the food, it should feel like a promise everyone can check.

This is the product design guide. [Accra Atelier](docs/DESIGN_SYSTEM.md) defines the shared palette, typography, motion, tokens and components. Use those foundations on both web and native; use this guide to decide what deserves the space.

## Three modes, three jobs

| Mode | Lead with | Take out |
| --- | --- | --- |
| **Discover** | One compelling image or illustration, a specific story, and a clear way to cook or explore. | Competing calls to action, photos of the wrong dish, and claims the story cannot support. |
| **Cook** | The action in front of you: the current step, how to tell it is done, and any running timer. | Decorative motion, secondary controls above the step, or a timer that covers the next action. |
| **Coordinate** | The current agreement, the next person responsible, and what happens if plans change. | Ambiguous states like “confirmed” before both sides agree, invented availability, and silent substitutions. |

Use the dish's actual name and explain unfamiliar words rather than replacing them. Distinguish a family technique, a regional example, and a defining feature of the dish. Use one visually dominant action per task state, not a red button on every card. The small screen comes first: the next action must clear the dock at 320px with enlarged text. On native, use platform navigation and sheets where they fit, not a copy of the web layout.

## First benchmark: Party Jollof

**From a link someone wants to open to rice they can tell is ready.** This is the first reference journey. The examples below describe the intended experience, not a claim that every step has shipped.

| Moment | Leave behind | Build toward |
| --- | --- | --- |
| Open a shared recipe | A generic site card or a link that lands on Home. | The dish name, the right photo, and a link that goes directly to Party Jollof with no sign-in. The card describes the recipe; it does not promise a time saving. |
| Read before cooking | Portions and track buried below several competing buttons. | Make “From scratch · Serves 12” legible when those selections apply. Show what changes as servings change. Place optional chef notes beside the relevant step and keep them optional. |
| Cook with wet hands | Ingredients and settings fill the first viewport. | Put the instruction and a recipe-specific doneness cue above the fold. Next is easy to hit; Back, timer and rescue remain findable. A finished timer is clear without sound, motion or color alone. |
| Put down the phone and come back | A reset timer or a silently lost step. | Resume the same step and checklist. Running timers reflect elapsed time; paused ones stay paused. If recovery is unavailable, say so before the cook relies on it. |
| Pass the recipe on | A screenshot or link that leaks the cook's notes or progress. | A shareable dish link, a copy fallback, and a legible print option. Sharing never includes private notes, progress or personal settings. |

See the [annotated Jollof walkthrough and Light Soup transfer check](docs/design-reference/party-jollof.md) for the browser evidence and open device checks.

Start with the [web recipe](src/components/RecipeDetailView.tsx), [web sharing](src/components/RecipeShareAction.tsx), and [native Cook Mode](apps/mobile/app/cook/%5Bid%5D.tsx). The browser transfer check passed for goat Light Soup; real phones and uncoached cooking still gate the standard. The magazine edition is an art-direction reference, not a promise of an in-app download.

## Apply the bar to the next two journeys

**Dinner Clock · Plan → Now → Next → Serve.** A planning timeline is useful before the stove is on. During a live cook, show the current task, what is coming up, and the impact on serving. Rehearse three dishes with one running late and one shared oven. Don't release the oven until the cook confirms it is free. Don't show a new serve time as certain when readiness is unknown. Start from the [web Dinner Clock](src/components/DinnerClockView.tsx).

**Hosting · Request → agreement → pickup → receipt.** Rehearse one managed drop-off, not an open marketplace. A request is not a booking, and a proposed move from 12 to 16 guests does not replace the accepted agreement until both sides accept the revision. Make the pickup check, current custody, named receiver and next owner visible to the people who need them. If a required allergen label is missing, do not hand off; route it to the operator. Late or absent receiver is an exception, not “delivered.” A tabletop rehearsal is not proof of safe field operation.

## What earns a checkmark

- **Browser:** Name the build and the exact workflow tested. At minimum, check 320px with enlarged text, light and dark, keyboard focus and return, reduced motion, and the relevant failure/recovery path. A route opening is not an interaction pass.
- **Physical phone:** Exercise the actual share sheet, text scaling, timers and screen-reader flow on iOS and Android wherever those features apply. A browser fixture is not device sign-off.
- **Kitchen or service:** Have someone cook from the instructions without coaching. For a managed drop-off, record who acted, what they knew, who owned the exception and whether the handoff stopped or completed correctly. Keep simulation and real service evidence separate.

Record the evidence and the gaps in the PR. Change the guide when an example proves a better reusable pattern, not just because a new screen looks good.
