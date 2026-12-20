import {createHmac,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'

export const ROLES=['attendee','student','organizer','dispatcher','admin']
export const RIDER_ROLES=['attendee','student']

export function hashPassword(password){
 if(typeof password!=='string'||password.length<6)throw new Error('Password must be at least 6 characters.')
 const salt=randomBytes(16).toString('hex')
 const derived=scryptSync(password,salt,64).toString('hex')
 return `scrypt$${salt}$${derived}`
}

export function verifyPassword(password,stored){
 if(typeof password!=='string'||typeof stored!=='string')return false
 const parts=stored.split('$')
 if(parts.length!==3||parts[0]!=='scrypt')return false
 const [,salt,expectedHex]=parts
 try{
  const derived=scryptSync(password,salt,64)
  const expected=Buffer.from(expectedHex,'hex')
  if(derived.length!==expected.length)return false
  return timingSafeEqual(derived,expected)
 }catch{
  return false
 }
}

const b64url=input=>Buffer.from(input).toString('base64url')
const unb64url=input=>Buffer.from(input,'base64url').toString('utf8')

export function signToken(payload,secret,ttlSeconds=8*3600){
 if(!secret||secret.length<12)throw new Error('Token secret is not configured.')
 const header=b64url(JSON.stringify({alg:'HS256',typ:'JWT'}))
 const now=Math.floor(Date.now()/1000)
 const claims={...payload,iat:now,exp:now+ttlSeconds,jti:randomBytes(12).toString('hex')}
 const body=b64url(JSON.stringify(claims))
 const signing=`${header}.${body}`
 const sig=createHmac('sha256',secret).update(signing).digest('base64url')
 return {token:`${signing}.${sig}`,expiresAt:new Date(claims.exp*1000).toISOString(),jti:claims.jti}
}

export function verifyToken(token,secret){
 if(typeof token!=='string'||!secret)return null
 const parts=token.split('.')
 if(parts.length!==3)return null
 const [header,body,sig]=parts
 const signing=`${header}.${body}`
 const expected=createHmac('sha256',secret).update(signing).digest('base64url')
 const a=Buffer.from(sig),b=Buffer.from(expected)
 if(a.length!==b.length||!timingSafeEqual(a,b))return null
 try{
  const claims=JSON.parse(unb64url(body))
  if(!claims||typeof claims.exp!=='number'||claims.exp<=Math.floor(Date.now()/1000))return null
  return claims
 }catch{
  return null
 }
}

export function generateTempPassword(length=12){
 const chars='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$'
 const bytes=randomBytes(length)
 let out=''
 for(let i=0;i<length;i++)out+=chars[bytes[i]%chars.length]
 return out
}

export function publicUser(u){
 if(!u)return null
 const {passwordHash,pk,...rest}=u
 return rest
}
