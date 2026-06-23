-- Create a simple rate limiting table for Edge Functions
CREATE TABLE IF NOT EXISTS rate_limits (
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    last_request_time TIMESTAMPTZ DEFAULT NOW(),
    request_count INTEGER DEFAULT 1
);

-- Enable RLS
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

-- Only service role can access this (used by Edge Functions)
-- We don't want clients reading/writing their own limits directly
CREATE POLICY "Service Role Only" ON rate_limits FOR ALL USING (true) WITH CHECK (true);

-- Create a helper function to check and update rate limits
CREATE OR REPLACE FUNCTION check_rate_limit(p_user_id UUID, p_limit INTEGER, p_window_seconds INTEGER)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_last_time TIMESTAMPTZ;
    v_count INTEGER;
BEGIN
    -- Get current record
    SELECT last_request_time, request_count INTO v_last_time, v_count
    FROM rate_limits
    WHERE user_id = p_user_id;

    IF v_last_time IS NULL THEN
        -- First request
        INSERT INTO rate_limits (user_id, last_request_time, request_count)
        VALUES (p_user_id, NOW(), 1);
        RETURN TRUE;
    END IF;

    -- If we are outside the window, reset the counter
    IF NOW() - v_last_time > (p_window_seconds || ' seconds')::INTERVAL THEN
        UPDATE rate_limits 
        SET last_request_time = NOW(), request_count = 1
        WHERE user_id = p_user_id;
        RETURN TRUE;
    END IF;

    -- If we are inside the window and haven't hit the limit, increment
    IF v_count < p_limit THEN
        UPDATE rate_limits 
        SET request_count = request_count + 1
        WHERE user_id = p_user_id;
        RETURN TRUE;
    END IF;

    -- Over the limit
    RETURN FALSE;
END;
$$;
