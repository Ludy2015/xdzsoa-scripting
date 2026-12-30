import {
  Button,
  HStack,
  Image,
  List,
  Navigation,
  NavigationStack,
  Section,
  Spacer,
  Text,
  TextField,
  Toggle,
  useState,
} from "scripting"
import {
  getBaseUrl,
  getRememberPassword,
  getSavedAccount,
  getSavedPassword,
  loginWithPassword,
  setRememberPassword,
} from "../services/api"
import { showAlert } from "../utils/feedback"

interface LoginPageProps {
  onLoginSuccess: () => void
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const dismiss = Navigation.useDismiss()
  const [baseUrl, setBaseUrl] = useState<string>(getBaseUrl())
  const [account, setAccount] = useState<string>(getSavedAccount())
  const [password, setPassword] = useState<string>(getSavedPassword())
  const [rememberPwd, setRememberPwd] = useState<boolean>(getRememberPassword())
  const [loading, setLoading] = useState<boolean>(false)

  const handleToggleRemember = (val: boolean) => {
    setRememberPwd(val)
    setRememberPassword(val)
  }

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
      <List
        tint="systemBlue"
        navigationTitle="账号登录"
        navigationBarTitleDisplayMode="inline"
        toolbar={{
          cancellationAction: (
            <Button action={() => dismiss()}>
              <Image systemName="xmark" />
            </Button>
          ),
        }}
      >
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
          <Toggle
            title="记住密码"
            value={rememberPwd}
            onChanged={handleToggleRemember}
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
