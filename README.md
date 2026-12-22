# Training App

A mobile-first PWA for experienced strength-training lifters, with an AI coach
that proposes plan changes for the user to approve.

> Status: milestone A0 is done (skeleton and first deploy). Live: https://muscle-app-wheat.vercel.app

## Documentation

- [Product](docs/product.md)
- [Architecture](docs/architecture.md)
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
