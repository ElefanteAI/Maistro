param([Parameter(Mandatory = $true)][string]$Target)
$ErrorActionPreference = 'Stop'
Import-Module Microsoft.PowerShell.Security -ErrorAction Stop
$signature = Get-AuthenticodeSignature -LiteralPath $Target
$signature.Status.ToString()
