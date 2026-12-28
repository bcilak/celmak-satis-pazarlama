import './exportWorkspace.css'
import {ChangeConfirmation} from "./ChangeConfirmation"
import { AppErrorBoundary } from "./AppErrorBoundary"
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import App from './App'
import './styles.css'
import './finance.css'
import './corporate.css'
import './workspace.css'

const router=createBrowserRouter([{path:'*',element:<App/>}])

createRoot(document.getElementById('root')!).render(
  <StrictMode><AppErrorBoundary><ChangeConfirmation/><RouterProvider router={router}/></AppErrorBoundary></StrictMode>,
)

import './guidedForms.css'
