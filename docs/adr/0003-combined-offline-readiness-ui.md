# Report combined Offline Readiness without making the full collection mandatory

Status: accepted design; implementation not authorized by this documentation task.

The owner confirmed that both the main status button and dialog must report red **Not ready** unless required Tool resources and a full compatible Verified Collection Snapshot are verified locally, green **Ready** only when both are verified, and orange **Error** on an error with brief recovery guidance. This deliberately favors a conservative complete-offline assurance over the previous Tool-only headline; it does not prevent using working Tools or the sample, make the full collection a required precache resource, or merge the independent lifecycles established by ADR-0002.

The owner also chose one informed Download activation instead of a second download confirmation: the action must disclose the current release's dynamic size and “Automatic updates may use mobile data.” before activation, and consent must remain bound to that disclosed release. Removing the extra step trades repeated confirmation for clarity at the action, not for implicit downloads, weakened release checks, or removal of destructive confirmations.

## Relationship to earlier decisions

This supersedes the Tool-only headline and separate first-download confirmation presentation in the earlier readiness/verified-update specifications, not their consent or data-preservation guarantees. ADR-0001's single-origin architecture and ADR-0002's independent collection updates, mobile-data policy, and retention of the working snapshot remain unchanged. A failed replacement reports Error while still explaining that the old verified data remains usable.

Other reversible presentation choices, test coverage, and the three proposed implementation slices are recorded in the [Offline status UI spec](../../.scratch/offline-status-ui/spec.md). This record captures confirmed design decisions, not delivery, ticket approval, or physical-device certification.
