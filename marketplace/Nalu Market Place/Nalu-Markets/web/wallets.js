const WalletDirectory=(()=>{
 const alphabet='rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';
 function xrpl(address){return typeof address==='string'&&address.length>=25&&address.length<=35&&address.startsWith('r')&&[...address].every(c=>alphabet.includes(c))&&/[A-Za-z]/.test(address.slice(1))}
 function bifrost(address){return xrpl(address)}
 function validate(provider,address){if(/\b(seed|secret|mnemonic|private key|xprv|family seed)\b/i.test(address)||/^[A-Fa-f0-9]{64}$/.test(address))return {valid:false,error:'Private or secret material is not accepted. Enter only a public address.'};let valid=provider==='xaman'?xrpl(address.trim()):provider==='bifrost'?bifrost(address.trim()):false;return {valid,error:valid?'':'Enter a public XRPL address beginning with r and using valid XRPL base58 characters.'}}
 return {validate,xrpl,bifrost};
})();
