import type { TestProject } from 'vitest/node';
import { createMigratedDatabase, startCluster, type Cluster } from './pg';

// One throw-away PostgreSQL per test run. Integration test files clone `kku_template`
// (shim + every migration) into their own database, so they never share state.
let cluster: Cluster | null = null;

export async function setup(project: TestProject) {
  const needsDb = project.config.include.some((p) => p.includes('integration'));
  if (!needsDb) return;
  cluster = await startCluster();
  await createMigratedDatabase(cluster.port, 'kku_template');
  project.provide('pgPort', cluster.port);
}

export async function teardown() {
  await cluster?.stop();
}

declare module 'vitest' {
  export interface ProvidedContext {
    pgPort: number;
  }
}
