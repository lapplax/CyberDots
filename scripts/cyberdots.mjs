#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { runCli } from './lib/cli-runner.mjs';

const localRepoRoot = fileURLToPath(new URL('../', import.meta.url));
runCli({ brand: 'cyberdots', localRepoRoot });
