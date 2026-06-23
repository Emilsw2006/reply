import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

Deno.serve(async (req) => {
    try {
        const supabase = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        )

        // Get the user from the authorization header
        const authHeader = req.headers.get('Authorization')
        if (!authHeader) throw new Error('No authorization header')

        // Get the user from Supabase to verify they are deleting themselves
        const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''))
        if (authError || !user) throw new Error('Invalid user')

        // 1. Strict validation: no body should be passed to this endpoint. Let's make sure they aren't trying to pass a different user ID.
        try {
            const bodyText = await req.text()
            if (bodyText.trim() !== '') {
                return new Response(JSON.stringify({ error: 'This endpoint does not accept a body. Deletion is tied solely to the authenticated token.' }), {
                    status: 400,
                    headers: { "Content-Type": "application/json" }
                })
            }
        } catch {
            // Ignoring text read error
        }

        // 2. Rate Limiting for safety
        const { data: isAllowed, error: rateErr } = await supabase.rpc('check_rate_limit', {
            p_user_id: user.id,
            p_limit: 3, // Stricter for account deletion (e.g., retries)
            p_window_seconds: 60
        })
        if (rateErr) console.error('Rate limit check error:', rateErr)
        if (isAllowed === false) return new Response(JSON.stringify({ error: 'Rate limit exceeded. Please wait.' }), {
            status: 429,
            headers: { "Content-Type": "application/json" }
        })

        const userId = user.id
        console.log(`Deleting user: ${userId}`)

        // 1. Delete user from auth.users (This will cascade if SQL setup correctly)
        const { error: deleteError } = await supabase.auth.admin.deleteUser(userId)
        if (deleteError) throw deleteError

        return new Response(JSON.stringify({ message: 'User deleted successfully' }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        })
    } catch (err) {
        console.error("Delete User Error:", err.message)
        return new Response(JSON.stringify({ error: err.message }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        })
    }
})
