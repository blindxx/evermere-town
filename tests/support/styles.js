// The rules in public/style.css, so that a check reads what a rule says and
// not how the file is spaced.
const { read } = require("./page");
// Split at a mark, except inside brackets.
function split(text, mark) {
  const parts = [""];
  let depth = 0;
  for (const c of text) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === mark && !depth) parts.push("");
    else parts[parts.length - 1] += c;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}
const tidy = (text) =>
  text
    .replace(/\s+/g, " ")
    .replace(/ ?([,>]) ?/g, "$1")
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")")
    .trim();
function parse(css, media = "") {
  const rules = [];
  for (let at = 0, open; (open = css.indexOf("{", at)) >= 0;) {
    let end = open + 1;
    for (let depth = 1; depth; end++) depth += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0;
    const head = tidy(css.slice(at, open)),
      body = css.slice(open + 1, end - 1);
    if (head.startsWith("@media"))
      rules.push(...parse(body, head.slice(6).replace(/: /g, ":").trim()));
    else if (!head.startsWith("@"))
      rules.push({
        media,
        selectors: split(head, ","),
        lines: split(body, ";").map((line) => [
          line.slice(0, line.indexOf(":")).trim(),
          tidy(line.slice(line.indexOf(":") + 1)),
        ]),
      });
    at = end;
  }
  return rules;
}
const rules = parse(read("style.css").replace(/\/\*[\s\S]*?\*\//g, ""));
// Every value the file gives a property for exactly this selector, in order.
// media is the query as written, such as "(max-width:780px)", or "any" to look
// both outside and inside every query.
function values(selector, property, media = "") {
  return rules
    .filter(
      (rule) =>
        (media === "any" || rule.media === media) && rule.selectors.includes(tidy(selector)),
    )
    .flatMap((rule) => rule.lines.filter((line) => line[0] === property).map((line) => line[1]));
}
module.exports = { values };
