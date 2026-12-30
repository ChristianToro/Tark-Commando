# Backlog: after the MVP

Agreed for later builds. Nothing here is in MVP scope.

## Secure container

**Goal:** a small container whose contents survive death. In the MVP, everything carried is lost.

**Requirements**
- Items inside are kept on every kind of death, including quitting or closing the tab mid-raid.
- Everything outside it is still lost.
- It uses the same grid rules as other containers: item sizes, rotation, no overlaps.
- Tests must show that death never duplicates or loses an item inside it.
- Existing MVP saves must migrate to the version that adds it.

**Open questions**
- How big is it, and can it be upgraded?
- How does the player get it: from the start, a quest or a trader?
- Which items are banned? Guns and armour are the likely candidates.
- Can fetched quest items go in it? That would let them survive death.
- Can items be moved into it at any time during a raid?

## Trader loyalty from purchases

Buying from a trader also raises loyalty with them. In the MVP, only quests do.

**Open questions**
- How much does spending count compared with quests?
- How do we stop buy-and-resell loops from farming loyalty?
