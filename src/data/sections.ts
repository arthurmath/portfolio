import type { Section } from '../types';

/**
 * Single source of truth for the 6 portfolio stops.
 *
 * Each stop has:
 *   - position    where the marker sits on the island (world coords)
 *   - focusPos    where the camera lands when this stop is clicked
 *                 (orientation is fixed, so only a position is needed)
 *   - modelPath   optional path under /public, e.g. '/models/tree.glb'
 *                 (drop poly-pizza.com GLBs there and reference them here;
 *                 the loaded model replaces the placeholder marker)
 */
export const sections: Section[] = [
  {
    id: 'formation',
    title: 'Formation',
    position: [-5.5, 0.6, -3.5],
    focusPos: [-1.65, 4.1, 0.98],
    color: 0xff6b6b,
    content: {
      text: 'Prep classes, Arts et Métiers, Sorbonne, Centrale — the academic path that shaped how I approach problems.',
      image: undefined,
    },
    modelPath: null,
  },
  {
    id: 'jobs',
    title: 'Jobs',
    position: [-2, 0.6, 5.5],
    focusPos: [1.85, 4.1, 9.98],
    color: 0xffb347,
    content: {
      text: 'EDF (quantum computing research), Hexamind, Niji — building products and shipping research.',
      image: undefined,
    },
    modelPath: null,
  },
  {
    id: 'dev_projects',
    title: 'Dev Projects',
    position: [4.5, 0.6, 3.5],
    focusPos: [8.35, 4.1, 7.98],
    color: 0x6cd1ff,
    content: {
      text: 'SubwayAI, RaceAI, Kaggle notebooks, Bitcoin tooling, Newton fractals, VicFit, magnetic simulations, vocal car agent, Flappy AI.',
      image: undefined,
    },
    modelPath: null,
  },
  {
    id: 'skills',
    title: 'Skills',
    position: [6.0, 0.6, -2.5],
    focusPos: [9.85, 4.1, 1.98],
    color: 0xb079ff,
    content: {
      text: 'Python, JavaScript / TypeScript, Three.js, PyTorch, React, Node.js, C++, Docker, Git.',
      image: undefined,
    },
    modelPath: null,
  },
  {
    id: 'other_projects',
    title: 'Other Projects',
    position: [1.5, 0.6, -5.5],
    focusPos: [5.35, 4.1, -1.02],
    color: 0xff77c4,
    content: {
      text: 'Group theory paper, philosophical essay on the philosophy of mind, AI consciousness company talk.',
      image: undefined,
    },
    modelPath: null,
  },
  {
    id: 'hobbies',
    title: 'Hobbies',
    position: [-4.5, 0.6, 2.5],
    focusPos: [-0.65, 4.1, 6.98],
    color: 0x8be04e,
    content: {
      text: 'Trumpet, traveling, skateboarding, football.',
      image: undefined,
    },
    modelPath: null,
  },
  {
    id: 'center_pine',
    title: 'Pine Tree',
    position: [0, 0.5, 0],
    focusPos: [3.85, 4.0, 4.48],
    color: 0x2d5a27,
    content: {
      text: 'A majestic pine tree standing at the heart of the island.',
    },
    modelPath: '/models/Pine.glb',
    isStatic: true,
  },
];
