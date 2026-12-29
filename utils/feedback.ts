interface GlobalDialogLike {
  alert?: (options: {
    title?: string
    message: string
    buttonLabel?: string
  }) => Promise<void>
  confirm?: (options: {
    title?: string
    message: string
    cancelLabel?: string
    confirmLabel?: string
  }) => Promise<boolean>
  actionSheet?: (options: {
    title: string
    message?: string
    cancelButton?: boolean
    actions: Array<{ label: string; destructive?: boolean }>
  }) => Promise<number | null>
}

interface GlobalNotificationLike {
  schedule?: (options: {
    title?: string
    subtitle?: string
    body: string
    triggerDate?: Date
    sound?: string
  }) => Promise<unknown>
}

/**
 * 弹窗提示（优先使用 Scripting 全局 Dialog.alert，其次全局 alert）
 */
export async function showAlert(title: string, message: string): Promise<void> {
  const g = globalThis as Record<string, unknown>
  const dialog = g.Dialog as GlobalDialogLike | undefined
  if (dialog && typeof dialog.alert === "function") {
    try {
      await dialog.alert({ title, message, buttonLabel: "确定" })
      return
    } catch {
      // 降级尝试全局 alert
    }
  }
  const globalAlert = g.alert as
    | ((opts: { title?: string; message: string }) => Promise<void>)
    | undefined
  if (typeof globalAlert === "function") {
    try {
      await globalAlert({ title, message })
    } catch {
      // 忽略异常
    }
  }
}

/**
 * 二次确认弹窗（优先使用 Scripting 全局 Dialog.confirm，其次全局 confirm）
 */
export async function showConfirm(
  title: string,
  message: string,
  confirmLabel = "确定"
): Promise<boolean> {
  const g = globalThis as Record<string, unknown>
  const dialog = g.Dialog as GlobalDialogLike | undefined
  if (dialog && typeof dialog.confirm === "function") {
    try {
      return await dialog.confirm({
        title,
        message,
        cancelLabel: "取消",
        confirmLabel,
      })
    } catch {
      // 降级尝试全局 confirm
    }
  }
  const globalConfirm = g.confirm as
    | ((opts: { title?: string; message: string; confirmLabel?: string }) => Promise<boolean>)
    | undefined
  if (typeof globalConfirm === "function") {
    try {
      return await globalConfirm({ title, message, confirmLabel })
    } catch {
      return true
    }
  }
  return true
}

/**
 * 底部动作菜单（Bottom Sheet）
 */
export async function showActionSheet(options: {
  title: string
  message?: string
  actions: Array<{ label: string; destructive?: boolean }>
}): Promise<number | null> {
  const g = globalThis as Record<string, unknown>
  const dialog = g.Dialog as GlobalDialogLike | undefined
  if (dialog && typeof dialog.actionSheet === "function") {
    try {
      return await dialog.actionSheet({
        title: options.title,
        message: options.message,
        cancelButton: true,
        actions: options.actions,
      })
    } catch {
      return null
    }
  }
  return null
}

/**
 * 去除 HTML 标签并解码常见实体，保留基础换行
 */
export function stripHtml(raw: unknown): string {
  if (raw == null) return ""
  let text = String(raw)
  text = text
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, "\n\n")
  return text.trim()
}

/**
 * 生成列表摘要纯文本：合并换行与多余空白，避免卡片内参差不齐
 */
export function toSummaryText(raw: unknown): string {
  return stripHtml(raw)
    .replace(/[\r\n\t\u3000]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
}

/**
 * 发送即时本地系统通知
 */
export async function sendLocalNotification(title: string, body: string): Promise<void> {
  const g = globalThis as Record<string, unknown>
  const notif = g.Notification as GlobalNotificationLike | undefined
  if (notif && typeof notif.schedule === "function") {
    try {
      await notif.schedule({
        title,
        body,
        sound: "default",
      })
    } catch {
      // 未授权或不支持时不阻断主流程
    }
  }
}
