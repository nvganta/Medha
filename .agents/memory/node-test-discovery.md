---
name: Node test discovery
description: An environment-specific reason for keeping executable test bundles out of dependency directories.
---

Keep generated Node test bundles outside `node_modules`, including its cache directories.

**Why:** In this environment, Node 24's test runner reported “Could not find” for a bundle inside `node_modules/.cache` even though filesystem checks confirmed it existed. Running the same bundle outside dependency directories succeeded.

**How to apply:** Put generated test bundles in the ignored `generated-artifacts` directory rather than a dependency cache. Keep both Git and deployment ignores in place for these generated outputs.
