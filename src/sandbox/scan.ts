// Finds `import` in an art file's source; the sandbox has no module loader and a dynamic import() fails silently.
// Strings, template literals and comments are skipped.

export interface Position {
  line: number;
  col: number;
}

export function findImport(src: string): Position | undefined {
  let line = 1;
  let col = 1;
  const step = (n: number) => {
    for (let k = 0; k < n; k++) {
      if (src[i + k] === "\n") {
        line++;
        col = 1;
      } else col++;
    }
    i += n;
  };
  let i = 0;
  // open braces in each nested ${...}, innermost last; its closing brace returns to the template's text
  const open: number[] = [];
  // reads a template's text up to its closing backtick or its next ${ (code)
  const template = () => {
    while (i < src.length && src[i] !== "`") {
      if (src[i] === "$" && src[i + 1] === "{") {
        step(2);
        open.push(0);
        return;
      }
      step(src[i] === "\\" ? 2 : 1);
    }
    step(1);
  };
  while (i < src.length) {
    const c = src[i];
    const next = src[i + 1];
    if (c === "/" && next === "/") {
      while (i < src.length && src[i] !== "\n") step(1);
    } else if (c === "/" && next === "*") {
      step(2);
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) step(1);
      step(2);
    } else if (c === "`") {
      step(1);
      template();
    } else if (open.length && c === "{") {
      open[open.length - 1]++;
      step(1);
    } else if (open.length && c === "}") {
      step(1);
      if (open[open.length - 1]-- === 0) {
        open.pop();
        template();
      }
    } else if (c === '"' || c === "'") {
      step(1);
      while (i < src.length && src[i] !== c) step(src[i] === "\\" ? 2 : 1);
      step(1);
    } else if (src.startsWith("import", i) && !/[\w$]/.test(src[i - 1] ?? "") && /[\s(.]/.test(src[i + 6] ?? "")) {
      return { line, col };
    } else step(1);
  }
  return undefined;
}
