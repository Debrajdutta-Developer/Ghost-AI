# Distributed Learning Worker Protocol

The current worker module defines a contract only. It is intentionally not a remote execution system.

A future worker must:

- explicitly opt in and authenticate;
- have an enrolled/revoked/suspended state;
- receive only a bounded job kind;
- receive explicit CPU and memory ceilings;
- write artifacts only inside a sandbox-relative path;
- be auditable and revocable;
- never receive arbitrary shell commands or private user data.

The current implementation validates these invariants in `ghost_ai.learning.worker_protocol`. It does not open sockets, schedule remote work, execute untrusted code, or distribute private datasets.
