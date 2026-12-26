Imagine **Offline Chess is a LEGO castle that you're already playing with.**

Whenever I develop a new feature, I need to test whether it works without breaking anything else.

### Before test isolation

I would have to test new LEGO pieces on your actual castle. If something went wrong, your castle could temporarily become unusable.

To avoid this, I had to manually create a separate copy every time I wanted to test something.

### After test isolation

I now have an automatic LEGO copying machine.

```mermaid
flowchart TD
    A[Your Offline Chess project] --> B[Create temporary copy]
    B --> C[Build and test the copy]
    C --> D{All tests passed?}
    D -->|Yes| E[Report success]
    D -->|No| F[Report problems]
    E --> G[Clean up temporary copy]
    F --> G
    A --> H[Your live app stays untouched]

    style H fill:#dcfce7,color:#166534
    style E fill:#dcfce7,color:#166534
    style F fill:#fee2e2,color:#991b1b
```

### How this helps future development

| Benefit | What it means for you |
|---|---|
| **Safer development** | I can test changes while you continue using the app. |
| **No accidental disruption** | Testing doesn't overwrite the version being served through Cloudflare. |
| **Database protection** | Test puzzle collections cannot replace your production collection during isolated verification. |
| **Automatic cleanup** | Temporary test environments are removed after testing, including handled failures and cancellations. |
| **Consistent testing** | Future development sessions have one standard verification command. |
| **More reliable results** | Tests start in a fresh environment rather than inheriting leftovers from previous runs. |

### A real example

Suppose you ask me next month to introduce a new chess training mode.

I can now:

1. Implement the new training mode.
2. Run all existing tests and the new tests in isolation.
3. Fix any problems without interrupting your live installation.
4. Present the verified changes for your approval.
5. Deploy only when you approve.

Previously, I had to manually arrange that isolation. Now it's handled by one command.

### One important distinction

This is a **developer-facing improvement**, not a new feature in your chess app. You won't see any additional buttons or changes on your phone.

It also doesn't automatically run whenever code changes. I still need to invoke the verification command, since we deliberately excluded GitHub Actions.

**In short: we've built a safe testing playground beside your actual chess application, so I can experiment without disturbing what you're already using.**
