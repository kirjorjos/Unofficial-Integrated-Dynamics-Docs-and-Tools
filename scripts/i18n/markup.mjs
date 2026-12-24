export const countEscapedNewlines = (value) => {
  let count = 0;

  for (let index = 0; index < value.length; index += 1) {
    if (value[index] !== "\\" || value[index + 1] !== "n") continue;

    let backslashes = 0;

    for (
      let cursor = index - 1;
      cursor >= 0 && value[cursor] === "\\";
      cursor -= 1
    ) {
      backslashes += 1;
    }

    if (backslashes % 2 === 0) count += 1;
  }

  return count;
};

export const newlineProfile = (value) => ({
  escaped: countEscapedNewlines(value),
  literal: value.split("\n").length - 1,
});

export const newlineStyle = (value) => {
  const { escaped, literal } = newlineProfile(value);

  if (escaped > 0 && literal > 0) return "mixed";
  if (escaped > 0) return "escaped";
  if (literal > 0) return "literal";
  return "none";
};

export const newlineIntact = (source, translation) => {
  const expected = newlineProfile(source);
  const actual = newlineProfile(translation);

  return (
    expected.escaped === actual.escaped && expected.literal === actual.literal
  );
};
