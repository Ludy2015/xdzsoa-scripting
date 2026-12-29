import {
  Button,
  HStack,
  List,
  NavigationStack,
  Section,
  Spacer,
  Text,
  TextField,
  useState,
} from "scripting"
import {
  getBaseUrl,
  getSavedAccount,
  loginWithPassword,
} from "../services/api"
import { showAlert } from "../utils/feedback"

interface LoginPageProps {
  onLoginSuccess: () => void
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [baseUrl, setBaseUrl] = useState<string>(getBaseUrl())
  const [account, setAccount] = useState<string>(getSavedAccount())
  const [password, setPassword] = useState<string>("")
  const [loading, setLoading] = useState<boolean>(false)

  const handleLogin = async () => {
    const trimmedBaseUrl = baseUrl.trim()
    const trimmedAccount = account.trim()
    if (!trimmedBaseUrl) {
      await showAlert("提示", "请输入服务器接口地址")
      return
    }
    if (!trimmedAccount) {
      await showAlert("提示", "请输入账号")
      return
    }
    if (!password) {
      await showAlert("提示", "请输入密码")
      return
    }
    if (loading) return

    setLoading(true)
    try {
      await loginWithPassword(trimmedAccount, password, trimmedBaseUrl)
      onLoginSuccess()
    } catch (err) {
      await showAlert("登录失败", err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <NavigationStack tint="systemBlue">
      <List tint="systemBlue" navigationTitle="账号登录" navigationBarTitleDisplayMode="inline">
        <Section header={<Text>账号信息</Text>}>
          <TextField
            title="账号"
            prompt="请输入账号"
            value={account}
            onChanged={setAccount}
          />
          <TextField
            title="密码"
            prompt="请输入密码"
            value={password}
            onChanged={setPassword}
          />
        </Section>

        <Section header={<Text>服务器配置</Text>}>
          <TextField
            title="接口地址"
            prompt="请输入 OA 接口地址"
            value={baseUrl}
            onChanged={setBaseUrl}
          />
        </Section>

        <Section>
          <HStack>
            <Spacer />
            <Button
              title={loading ? "登录中..." : "登录"}
              action={handleLogin}
            />
            <Spacer />
          </HStack>
        </Section>
      </List>
    </NavigationStack>
  )
}
