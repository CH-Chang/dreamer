import type { ComponentType } from 'react'
import { isNative } from '../../platform/native'
import { GoogleButton } from './GoogleButton'
import { NativeGoogleButton } from './NativeGoogleButton'

export interface SignInIdentity {
  credential: string
  nonce?: string
}

export interface SignInButtonProps {
  onIdentity: (identity: SignInIdentity) => void
}

interface SignInProvider {
  id: string
  name: string
  Button: ComponentType<SignInButtonProps>
}

export const signInProviders: SignInProvider[] = [
  { id: 'google', name: 'Google', Button: isNative ? NativeGoogleButton : GoogleButton },
]
