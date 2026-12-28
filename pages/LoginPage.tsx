import {
  Button,
  Form,
  NavigationStack,
  Section,
  SecureField,
  Text,
  TextField,
  useState,
} from "scripting"
import {
  getBaseUrl,
  getSavedAccount,
  loginWithPassword,
} from "../services/api"

interface LoginPageProps {
  onLoginSuccess: () => void
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [baseUrl, setBaseUrl] = useState<string>(getBaseUrl())
  const [account, setAccount] = useState<string>(getSavedAccount())
  const [password, setPassword] = useState<string>("")
  const [loading, setLoading] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string>("")

  const handleLogin = async () => {
    const trimmedAccount = account.trim()
    if (!trimmedAccount) {
      setErrorMsg("请输入账号")
      return
    }
    if (!password) {
      setErrorMsg("请输入密码")
      return
    }
    if (loading) return

    setLoading(true)
    setErrorMsg("")
    try {
      await loginWithPassword(trimmedAccount, password, baseUrl)
      onLoginSuccess()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <NavigationStack>
      <Form navigationTitle="账号登录" navigationBarTitleDisplayMode="large">
        <Section header={<Text>账号信息</Text>}>
          <TextField
            title="账号"
            prompt="请输入账号"
            value={account}
            onChanged={setAccount}
          />
          <SecureField
            title="密码"
            prompt="请输入密码"
            value={password}
            onChanged={setPassword}
          />
        </Section>

        <Section header={<Text>服务器配置</Text>}>
          <TextField
            title="接口地址"
            prompt="http://oa.xd.sidwit.com/oa"
            value={baseUrl}
            onChanged={setBaseUrl}
          />
        </Section>

        {errorMsg ? (
          <Section>
            <Text foregroundStyle="systemRed">{errorMsg}</Text>
          </Section>
        ) : null}

        <Section>
          <Button
            title={loading ? "登录中..." : "登录"}
            action={handleLogin}
            disabled={loading}
          />
        </Section>
      </Form>
    </NavigationStack>
  )
}
