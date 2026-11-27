/**
 * Bootstrap entry point for Anya — 2.5D Movement Playground.
 */
import { Game } from './core/Game.js';

const game = new Game(document.body);
game.start();

window.addEventListener('beforeunload', () => {
  game.dispose();
});
