import { addProjectConfiguration } from '@nx/devkit';
import type { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';

import { projectGenerator } from './generator';

describe('project generator', () => {
  let tree: Tree;

  /** The lines of one section of the generated config.toml; null when it has no such section. */
  const section = (name: string): string[] | null => {
    const lines = (tree.read('apps/my-api/supabase/config.toml', 'utf-8') ?? '').split('\n');
    const start = lines.indexOf(`[${name}]`);
    if (start < 0) return null;
    const rest = lines.slice(start + 1);
    const end = rest.findIndex((line) => line.startsWith('['));
    return (end < 0 ? rest : rest.slice(0, end)).filter((line) => line !== '');
  };

  beforeEach(async () => {
    tree = createTreeWithEmptyWorkspace();
    addProjectConfiguration(tree, 'my-api', { root: 'apps/my-api' });
    await projectGenerator(tree, {
      project: 'my-api',
      skipInit: true,
      dbPort: 55142,
      apiPort: 55141,
      studioPort: 55143,
      inbucketPort: 55144,
    });
  });

  it('names the local mail server section as Supabase CLI v3 requires', () => {
    expect(section('inbucket')).toBeNull();
    expect(section('local_smtp')).toEqual(['enabled = true', 'port = 55144']);
  });

  it.each(['auth.email', 'auth.sms'])('turns %s on with `enabled`, not `enable_signup`', (name) => {
    expect(section(name)).toContain('enabled = true');
    expect(section(name)?.join('\n')).not.toContain('enable_signup');
  });

  it('keeps sign-ups open through `enable_signup` of [auth]', () => {
    expect(section('auth')).toContain('enable_signup = true');
  });
});
