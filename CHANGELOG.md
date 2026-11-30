# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Play on phones and tablets. Touch controls in the build yard: tap to place and select, drag to move parts or pan, pinch to zoom, and a Fit button. Phone layouts for upright (yard pinned on top, cards below) and sideways (yard and cards side by side).
- Stars, scrap and ranks: every job earns 1 to 3 stars (fewer misses and no hints earn more), stars become scrap, and your settlement rank climbs from Drifter to Chief Engineer. A star counter sits in the top bar; click it for your rank and badges.
- Ten badges (First Shift, Clean Lift, Hat Trick, Moon Rigger and more).
- Celebrations: a JOB DONE stamp, stars popping in, sparks and a scrap counter when a job passes; a short shake and a one-line nudge when a run fails.
- The chapter screen is now a trail of stops with one big Play button for the next job, and a picture of Kettle Hollow that rebuilds (walls, crane, water tower, lights) as the chapter's stars come in.
- Installable app: a web app manifest, home-screen icons and a service worker, so Chrome on Android (and desktop Chrome or Edge) can install the game and it opens offline. The title screen shows an "Install as an app" button when the browser offers it.

### Changed
- Far fewer clicks in handheld levels: no start card, talk merges into the step that follows it, setup steps move on by themselves once done, and the summary, go-deeper and free play move to the level-complete screen. Every explanation, law and job is still there (Still or Moving now takes 3 clicks instead of about 14).
- Manual projects show one job checklist instead of Start / Jobs / Debrief tabs; the debrief appears when the last job is signed off.
- The six tool buttons are one Tools drawer (their shortcut keys still work).
- The yard toolbar has one main button (Run, then Reset) and a More menu for speed, single step, force arrows and help. The status line only shows while placing a part.

### Fixed
- The page no longer grows wider than a narrow screen in the build yard.
- Selecting a part in a manual project opens the Jobs tab, where Properties lives.

## [0.2.0] - 2026-11-24

### Changed
- Act I is rebuilt as a physics sandbox. Every level and project is played in the build yard: place parts, type their settings with units, press Run, and the simulation decides. Multiple-choice questions and answer boxes are gone.
- Handheld levels give a kit, ghost outlines and a guide, and teach each idea by showing it in the simulation before the rule is written with the player's own numbers.
- Manual projects give a job card and the full parts library; each job is signed off by the simulation.
- Scoring now judges the build: hints, failed runs and margin, plus the value, units, figures and SI form of any setting a job asks you to write down.

### Added
- A new physics engine: rigid bodies with a soft-step solver, contact friction, distance, revolute, weld, prismatic, pulley and winch joints, cables and chains with breaking loads, structures, sensors, replay and a camera.
- The build yard: typed dials with unit checking, a parts library (loads, pushes, cables, chains, springs, sheaves, jibs, winches, counterweights, spring scales, load cells, stopwatches, tapes, pendulums, balances, calipers, gates, rams, tanks, latches, sleds, boards and posts), a gauge strip, and Run, Step and Reset.
- A physics lab page for trying the engine on its own.
- Reference builds for every job, checked headless by the tests.

## [0.1.0] - 2026-11-24

### Added
- Game engine: unit and dimension parser with SI prefix rules, significant-figure and rounding checker, answer checker that classifies errors, scoring with S/A/B/C grades, and a versioned save system with export and import.
- Handheld (guided) and manual (brief-only) mode runners, tiered hints and "prove it" mastery checks.
- Workshop tools: formula sheet, calculator, unit converter, dimension checker, sig-fig gauge and field notebook.
- Physics scenes: gantry hoist, rail yard, gate and cantilever beam, gravity lab, scales and lunar rig, equipment ratings (bridge, lift, axle) and measuring bench.
- Synthesized sound effects and ambience.
- Play online through GitHub Pages, and an offline zip download attached to each release.
- Act I, Rustline Depot (Chapter 1, General Principles): chapter hub, formula sheet entries, eleven handheld levels (H1 to H11), six manual projects (P1 to P6) and six free sandboxes.
