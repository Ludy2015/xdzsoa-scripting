import { Navigation, NavigationStack, Script, useState } from "scripting"
import { AttendancePage } from "./pages/AttendancePage"
import { LoginPage } from "./pages/LoginPage"
import { getToken } from "./services/api"

function App() {
  const [loggedIn, setLoggedIn] = useState<boolean>(Boolean(getToken()))

  if (!loggedIn) {
    return <LoginPage onLoginSuccess={() => setLoggedIn(true)} />
  }

  return <AttendancePage onLogout={() => setLoggedIn(false)} />
}

async function run() {
  await Navigation.present({
    element: (
      <NavigationStack>
        <App />
      </NavigationStack>
    ),
  })
  Script.exit()
}

run()
