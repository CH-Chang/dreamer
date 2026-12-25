import './index.css'
import { createRoot } from 'react-dom/client'
import { Root } from './app/Root'
import { serverGateway } from './app/server-gateway'
import { useSession } from './stores/session'

// Earlier versions kept a Google access token here.
localStorage.removeItem('dreamer_auth')
useSession.setState({ gateway: serverGateway })

createRoot(document.getElementById('root')!).render(<Root />)
