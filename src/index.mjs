import { fileURLToPath } from 'url'
import express from 'express'
import { config } from './config.mjs'
import routes from './routes.mjs'
import { db, ready as dbReady } from './db.mjs'
import { show404Page, showErrorPage } from './methods.mjs'
import { isEnabled as safeBrowsingEnabled } from './safeBrowsing.mjs'

const app = express()

// За Traefik реальный IP приходит в X-Forwarded-For.
// Без этого rate limit считает все запросы как один IP прокси.
app.set('trust proxy', config.trustProxy)
app.disable('x-powered-by')

app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('X-Frame-Options', 'DENY')
    next()
})

// Форма шлёт одно плоское поле link: вложенные объекты и массивы (extended) не нужны
app.use(express.json({ limit: '16kb' }))
app.use(express.urlencoded({ extended: false, limit: '16kb' }))
app.use('/public', express.static(fileURLToPath(new URL('./public', import.meta.url))))

app.use(routes)

app.use((req, res) => {
    show404Page(res)
})

// Битый JSON, слишком большое тело, ошибка базы: отвечаем коротко, без стека наружу
// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
    const status = error.status || error.statusCode || 500

    if (status >= 500) console.error('Request error:', error)
    if (res.headersSent) return

    showErrorPage(req, res, status)
})

try {
    await dbReady
}
catch (error) {
    // Без базы сервис бесполезен: падаем, Docker перезапустит контейнер
    console.error('DB init error:', error)
    process.exit(1)
}

const server = app.listen(config.port, (error) => {
    if (error) throw error

    console.log(`Listening at http://localhost:${config.port}`)
    console.log(`Safe Browsing check: ${safeBrowsingEnabled ? 'enabled' : 'disabled (no SAFE_BROWSING_API_KEY)'}`)
})

// Деплой перезапускает контейнер: дописываем текущие запросы и закрываем базу,
// а не ждём SIGKILL посреди записи в SQLite
function shutdown (signal) {
    console.log(`${signal}: shutting down`)
    server.close(() => {
        db.close().finally(() => process.exit(0))
    })
    server.closeIdleConnections()
    setTimeout(() => process.exit(1), 8000).unref()
}

process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
