import { Navigation, Script, useState } from "scripting"
import { HomePage } from "./pages/HomePage"
import { LoginPage } from "./pages/LoginPage"
import { getToken } from "./services/api"

function App() {
  const [loggedIn, setLoggedIn] = useState<boolean>(Boolean(getToken()))

  if (!loggedIn) {
    return <LoginPage key="login" onLoginSuccess={() => setLoggedIn(true)} />
  }

  return <HomePage key="home" onLogout={() => setLoggedIn(false)} />
}

async function run() {
  await Navigation.present({
    element: <App />,
    modalPresentationStyle: "fullScreen",
    swipeBackBehavior: "dismiss",
  })
  Script.exit()
}

run()
