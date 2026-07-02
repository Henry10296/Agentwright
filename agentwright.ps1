$scriptRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
node (Join-Path $scriptRoot "dist/cli.js") @args
