const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const coreRoot = path.resolve(workspaceRoot, 'packages/core');

const config = getDefaultConfig(projectRoot);

// Allow Metro to watch and transpile shared @va-dunu/core TypeScript source
config.watchFolders = [coreRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
config.resolver.extraNodeModules = {
  '@va-dunu/core': path.resolve(coreRoot, 'src'),
};

module.exports = config;
