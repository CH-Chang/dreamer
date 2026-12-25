import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { App } from './App'

const router = createBrowserRouter([{ path: '*', Component: App }], { basename: import.meta.env.BASE_URL })

export const Root = () => <RouterProvider router={router} />
