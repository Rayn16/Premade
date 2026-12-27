// Joins site/src's parts, in name order, into site/index.html (git ignores that one: change the parts). Every test that
// opens the page loads this first; pages.yml joins them itself. By hand: node site/join.js
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, 'src'), page = path.join(__dirname, 'index.html');
const joined = Buffer.concat(fs.readdirSync(src).sort().map((f) => fs.readFileSync(path.join(src, f))));
if (!fs.existsSync(page) || !fs.readFileSync(page).equals(joined)) { // in one step: another test may be reading it
  fs.writeFileSync(`${page}.${process.pid}.tmp`, joined);
  fs.renameSync(`${page}.${process.pid}.tmp`, page);
}
