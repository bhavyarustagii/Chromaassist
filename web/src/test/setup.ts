import '@testing-library/jest-dom/vitest'

// jsdom has no canvas implementation; make getContext quietly return null.
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext
