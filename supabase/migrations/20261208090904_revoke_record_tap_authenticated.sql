-- record_tap is called only by reader devices (role anon). Logged-in dashboard users never call it.
revoke execute on function public.record_tap(text, text) from authenticated;
