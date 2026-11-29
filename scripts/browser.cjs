const {chromium: engine, ...rest} = require('playwright');
const fs = require('node:fs');
const executable = process.env.WEBTOOL_CHROME || (fs.existsSync('/usr/lib/chromium/chromium') ? '/usr/lib/chromium/chromium' : null);
module.exports = {...rest, chromium: {launch: options => engine.launch(executable ? {...options, channel: undefined, executablePath: executable} : options)}};
