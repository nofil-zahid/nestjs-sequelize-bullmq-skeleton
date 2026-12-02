const path = require('path');

process.env.TS_NODE_PROJECT = path.join(__dirname, '../tsconfig.sequelize.json');
require('ts-node/register/transpile-only');
require('sequelize-cli/lib/sequelize');
