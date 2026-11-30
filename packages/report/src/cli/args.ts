export function positionalArgs(args: string[]): string[] {
  const result: string[] = [];
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;
    if (arg.startsWith("-")) {
      if (flagTakesValue(arg)) index += 1;
      continue;
    }
    result.push(arg);
  }
  return result;
}

export function flagValue(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  if (index === -1) return undefined;
  return args[index + 1];
}

export function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

export function isHelpFlag(arg: string): boolean {
  return arg === "-h" || arg === "--help";
}

function flagTakesValue(flag: string): boolean {
  return [
    "--adapter",
    "--config",
    "--contract",
    "--expected-exit",
    "--gate",
    "--name",
    "--out",
    "--output",
    "--reflect",
    "--report",
    "--reporter",
    "--status",
    "--task",
    "--trace"
  ].includes(flag);
}
