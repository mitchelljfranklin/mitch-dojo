## Description

<!-- Briefly describe the change and why it's needed. -->

## Checklist

- [ ] `npm run typecheck` passes
- [ ] `npm run lint` passes
- [ ] `npm run format:check` passes
- [ ] `npm run build` passes
- [ ] `npm run test` passes (set `TEST_DATABASE_URL` for integration tests)
- [ ] `npm run docs:build` passes (if docs changed)
- [ ] New code follows RBAC conventions (permissions defined, mapped, enforced, UI-gated)
- [ ] New server actions and route handlers validate input and follow existing auth/action patterns
- [ ] Docs updated if user-visible behaviour changed
