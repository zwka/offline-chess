# Offline Chess

A single installable, offline-first chess app that brings together several standalone chess training and study apps behind one home screen.

## Language

**Suite**:
The single installable app, "Offline Chess", that contains every Tool.
_Avoid_: App, bundle, launcher, shell

**Landing Page**:
The Suite's home screen for choosing a Tool and checking offline readiness, without prescribing a training sequence.
_Avoid_: Home, dashboard, menu, index

**Tool**:
One self-contained chess app reachable from the Landing Page: Blind Chess, PGN Reader, Woodpecker Generator, or Woodpecker Trainer.
_Avoid_: App, module, sub-app, feature

**Source App**:
The original standalone repository a Tool was transferred from; frozen once its Tool lives in the Suite.
_Avoid_: Upstream, original app, legacy app

**Handoff**:
Passing a generated Puzzle Set from Woodpecker Generator directly to Woodpecker Trainer inside the Suite, without a file, so the player can start solving at once.
_Avoid_: Transfer, send, share, export

**Theme**:
The Suite-wide visual appearance (light or dark) shared by the Landing Page and every Tool.
_Avoid_: Skin, color mode, Tactic Theme (a Woodpecker puzzle motif, unrelated)

**Saved Activity**:
A player's unfinished work and current place within a Tool, available to Resume when returning later. It is distinct from imported content and completed history.
_Avoid_: Draft, backup, Run (which has a specific meaning in Trainer)

**Puzzle Solution Study**:
A separate PGN Reader view of a Puzzle's supplied solution after the player has solved the Puzzle or revealed its solution. It leaves the player's existing PGN study separate and is not engine analysis.
_Avoid_: Analysis, Handoff (which passes a Puzzle Set from Generator to Trainer)

**Puzzle Collection**:
A published source of Puzzles available to Woodpecker Generator for creating Puzzle Sets. It is distinct from a player's generated Puzzle Set and personal training history.
_Avoid_: Puzzle Set (generated output), Library (PGN Reader content)

**Verified Collection Snapshot**:
A complete, verified version of a Puzzle Collection available locally and compatible with the installed Suite. A newer published version does not itself replace the snapshot available for offline use.
_Avoid_: Latest version (which may not be locally available or verified), backup (personal data recovery)

**Offline Readiness**:
The combined assurance that required Tool resources and a full, compatible Verified Collection Snapshot are available locally. It is distinct from connectivity and from the usability of individual Tools without the full Puzzle Collection.
_Avoid_: Tool readiness (only one part of the assurance), online status
