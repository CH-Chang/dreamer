package app.dreamer.data

interface Meeting {
    val unread: Int
    val readUpTo: String?
}

interface Channel<T : Meeting> {
    suspend fun open(): T
    suspend fun page(cursor: String?): Page<Message>
    suspend fun send(clientId: String, text: String, attachment: NewAttachment?): Message
    suspend fun read(messageId: String)
}
