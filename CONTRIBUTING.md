# Contributing

1. Use Node 22.13 or newer (`nvm use` reads `.nvmrc`). Chrome or Edge for the camera features.
2. `npm install`, then `npm run dev`.
3. Before opening a pull request, run `npm run lint && npm run typecheck && npm test && npm run build`.
4. Keep the rules in `CLAUDE.md`: no medical claims, no `any`, frames never leave the device, named constants instead of magic numbers.
5. Small commits with a clear message (`feat:`, `fix:`, `docs:`, `test:`).
6. Changes to calibration or colour constants need a row in `docs/VALIDATION.md` showing the runs behind them.
