$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
node (Join-Path $scriptRoot "packages/report/dist/cli.js") @args
