# PulseHunter · The filament atlas

![Current state of the six machines linked to one simulated resolver incident](images/console/cohort.png)

Choose *Simulation lab → Shared resolver drift → Locate*. Follow the six illuminated endpoints. The colors describe current readings. The highlighted paths describe membership in the selected incident. They make no inference about packet routes, dependencies or the direction of propagation.

## Three studies

I reviewed the first console and all 13 screen captures, then rendered these small Canvas experiments with the same illustrative fleet totals. Their point positions and values are design studies. The shipped SVG reads the workspace.

![Three layout experiments showing concentric rings, branching filaments and a field of vertical ridges](images/directions.png)

| Study | Visual impact and identity | Usability and cost | Decision |
|---|---|---|---|
| Phase | Cool concentric rings make a precise instrument. The radar metaphor feels familiar. | Cheap to draw. Sites compete for the same angular space and unlabeled rings are hard to compare. | Keep the circular aperture and the verified recovery breakdown. |
| Filament | Individual strands converge into a violet lens. The resulting silhouette is recognizable from across a room. | A selected path stays visible as its neighbors recede. Dense clusters require a second, labeled view. SVG can bound the work per site. | Use this for the main atlas, with a site directory and keyboard alternatives. |
| Terrain | Warm staggered elevations yield a graphic profile. The strongest peaks get attention immediately. | Height implies a quantity. Categorical faults would be misleading on a continuous scale. | Keep the principle of plotting real magnitude in deployment and impact views. |

[Linear’s account of redesigning application chrome](https://linear.app/now/how-we-redesigned-the-linear-ui) informed the quieter sidebar and removal of the heavy metric container. [Stripe’s globe engineering notes](https://stripe.com/blog/globe) informed the decision to budget detail up front. A bounded SVG fits this logical fleet and avoids a perpetual rendering loop. [web.dev’s animation guide](https://web.dev/articles/animations-guide) informed the preference for opacity and transforms on large surfaces. [W3C Technique C39](https://www.w3.org/WAI/WCAG22/Techniques/css/C39) informed the opt-in motion rules.

## Interaction contract

- The atlas represents four sites per page. Labels show site totals. Above 48 devices in a site, the diagram prioritizes the linked cohort, hardware risk and review states. The site directory pages through all devices in groups of 24. The device list remains available independently.
- Select **Health**, **CPU** or **Memory**. In resource views color encodes the latest reported percentage. The site badge continues to summarize health. Offline or missing data has no percentage. Use the device profile slider to inspect the history behind a reading.
- A new sample can send a brief inward pulse. A changed device state or explicit user selection highlights its path. A return to online status is distinct from the verification result stored in an incident. No idle network traffic is generated. The aperture and opening fan are entrance transitions.
- The incident strip is ordered by event index. It does not imply equal elapsed times. Inspect any event, including rollbacks. Newly appended evidence resets the strip to the current summary. The full log remains below it.
- The technician renders returned observations. Labels and visual transitions never create extra diagnostic steps. A response is a timestamped snapshot. Ask again to evaluate new evidence.
- Motion uses shared timing in `instrument.css`, local transitions in `record.css` and `experiences.css`, and a global reduced-motion fallback. In reduced motion the highlighted endpoints and labels still communicate selection. No WebGL, hosted font, external animation library or remote asset is required.

## Review passes

The first browser pass exposed tiny inline controls at narrow widths. The second gave phones dedicated site buttons, added resource layers and strengthened the distinction between selected and neighboring paths. A later pass connected *Locate* directly to a case and added an event summary. Reviewing a recorded rollback showed the strip could remain on old evidence after success. It now follows newly appended events, covered by a browser assertion.

See [verification](verification.md) for the tested widths, timing limits and remaining service checks.
