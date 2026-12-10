import { generateAgeKeyPair, encryptAgeFile, decryptAgeFile, encryptAgePasswordFile, decryptAgePasswordFile, encryptAgeDualFile, decryptAgeDualFile } from "../lib/age.ts"
const output=document.getElementById("results")
function report(s){output.append(s+"\n"); console.log(s)}
function assert(ok,msg){if(!ok)throw new Error(msg)}
async function rejects(fn){let rejected=false;try{await fn()}catch{rejected=true}assert(rejected,"unexpected successful decryption")}
async function run(){
 report("Enclave age browser engine test")
 report(navigator.userAgent)
 report("Secure context: "+isSecureContext)
 const input = new Uint8Array(196609).map((_,i)=>i%251)
 const file=new File([input],"test.bin")
 const password="Synthetic browser test #2026 password"
 const {recipient,identity}=await generateAgeKeyPair()
 report("PASS hybrid identity generation")
 const wrong=await generateAgeKeyPair()
 for(const [name,encrypt,decrypt,ext] of [
  ["hybrid",()=>encryptAgeFile(file,recipient),f=>decryptAgeFile(f,identity),".age"],
  ["password",()=>encryptAgePasswordFile(file,password),f=>decryptAgePasswordFile(f,password),".age"],
  ["both",()=>encryptAgeDualFile(file,recipient,password),f=>decryptAgeDualFile(f,identity,password),".age.age"]
 ]){
  const encrypted=await encrypt()
  const result=await decrypt(new File([encrypted],file.name+ext))
  const decoded=new Uint8Array(await result.blob.arrayBuffer())
  assert(decoded.length===input.length && decoded.every((v,i)=>v===input[i]),"bytes differ")
  assert(result.fileName===file.name,"name differs")
  report("PASS "+name+" 196609 bytes")
  if(name==="hybrid") await rejects(()=>decryptAgeFile(new File([encrypted],file.name+ext),wrong.identity))
  if(name==="password") await rejects(()=>decryptAgePasswordFile(new File([encrypted],file.name+ext),"wrong"))
  if(name==="both") {
   await rejects(()=>decryptAgeDualFile(new File([encrypted],file.name+ext),wrong.identity,password))
   await rejects(()=>decryptAgeDualFile(new File([encrypted],file.name+ext),identity,"wrong"))
  }
  const bytes=new Uint8Array(await encrypted.arrayBuffer());bytes[bytes.length-1]^=1
  await rejects(()=>decrypt(new File([bytes],file.name+ext)))
  report("PASS "+name+" rejects wrong secrets and tampering")
 }
 report("PASS ALL MODES")
}
run().catch(e=>report("FAIL "+(e?.stack||String(e))))
