# Muscle

A mobile-first PWA for experienced strength-training lifters, with an AI coach
that proposes plan changes for the user to approve.

> Status: the exercise library, the plan editor, workout logging, history with charts and
> accounts are live, and the app installs to the home screen. The AI coach
> answers training questions in a chat, also from the user's plans and logged workouts. It can
> propose changes to a plan or a whole new plan, which are saved only after the user approves.
> Live: https://muscle-app-wheat.vercel.app

## Documentation

- [Product](docs/product.md)
- [Architecture](docs/architecture.md)
- [Code structure](docs/code-structure.md)
- [Agent](docs/agent.md)
- [Data model](docs/data-model.md)
- [Deployment](docs/deployment.md)
- [Implementation plan](docs/implementation-plan.md)

## Running the project

```bash
npm install
npm run dev -w @training/server   # http://localhost:3001
npm run dev -w @training/client   # http://localhost:5173
```
