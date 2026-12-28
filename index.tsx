import { Navigation, Script, useState } from "scripting"
import { HomePage } from "./pages/HomePage"
import { LoginPage } from "./pages/LoginPage"
import { getToken } from "./services/api"

function App() {
  const [loggedIn, setLoggedIn] = useState<boolean>(Boolean(getToken()))

  if (!loggedIn) {
    return <LoginPage onLoginSuccess={() => setLoggedIn(true)} />
  }

  return <HomePage onLogout={() => setLoggedIn(false)} />
}

async function run() {
  await Navigation.present({
    element: <App />,
  })
  Script.exit()
}

run()
