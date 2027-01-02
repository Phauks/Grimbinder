/**
 * The part of the scripts' world written in Lua: an object with its commands, a player, vectors
 * and colours, and each script's own globals. What a command does is `command`'s (commands.ts);
 * the names are Tabletop Simulator's own (https://api.tabletopsimulator.com/).
 *
 * A command is called with a dot or a colon there, so what it is called on is dropped when it is
 * its first argument too.
 */
export const PRELUDE = String.raw`
local command, known = ...
local things, players = {}, {}
local Thing, Person = {}, {}

-- MoonSharp finds a command written with a capital too, such as Timer.Create.
local function uncapped(name)
	return type(name) == 'string' and name:match('^%u') and name:sub(1, 1):lower() .. name:sub(2)
end

local function bound(store, on, name)
	local own = rawget(on, store)
	if not own[name] then
		own[name] = function(first, ...)
			if rawequal(first, on) then return command(store .. '.' .. name, on, ...) end
			return command(store .. '.' .. name, on, first, ...)
		end
	end
	return own[name]
end

-- What some kinds of object keep in a part of their own, read and written as their value.
local function part(on)
	local function value() return tonumber(on.getValue()) or 0 end
	local function set(_, to)
		if to == nil then to = _ end
		return on.setValue(to)
	end
	return {
		getValue = function() return on.getValue() end,
		setValue = set,
		increment = function() return set(nil, value() + 1) end,
		decrement = function() return set(nil, value() - 1) end,
		clear = function() return set(nil, 0) end
	}
end
local function clock(on)
	local function step(name) return function() return command('thing.clock', on, name) end end
	return setmetatable({
		getValue = function() return on.getValue() end,
		setValue = function(_, to)
			if to == nil then to = _ end
			return on.setValue(to)
		end,
		pauseStart = step('pauseStart'),
		startStopwatch = step('startStopwatch'),
		showCurrentTime = step('showCurrentTime')
	}, {
		__index = function(_, name) return command('thing.get', on, 'clock_' .. name) end,
		__newindex = function(_, name, value) command('thing.set', on, 'clock_' .. name, value) end
	})
end
-- The screen on an object, or with Global the one over the whole view.
local screens = {}
local function screen(on)
	local guid = rawget(on, 'guid')
	if not screens[guid] then
		local own = {}
		screens[guid] = setmetatable(own, {
			__index = function(_, name)
				if name == 'loading' then return false end
				return function(first, ...)
					if rawequal(first, own) then return command('UI.' .. name, on, ...) end
					return command('UI.' .. name, on, first, ...)
				end
			end
		})
	end
	return screens[guid]
end
-- The parts of an object's model, which there is none of here: they take anything and do nothing.
local nothing = setmetatable({}, { __index = function() return function() end end })
Thing.__index = function(on, name)
	if name == 'UI' then return screen(on) end
	if name == 'Clock' then return command('thing.get', on, 'is_clock') and clock(on) or nil end
	if name == 'Counter' or name == 'TextTool' then return part(on) end
	if name == 'getComponent' or name == 'getComponentInChildren' or name == 'getChild' then
		command('thing.get', on, name)
		return function() return nothing end
	end
	if name == 'getChildren' or name == 'getComponents' then
		command('thing.get', on, name)
		return function() return { nothing } end
	end
	if known.thing[name] then return bound('thing', on, name) end
	local plain = uncapped(name)
	if plain and known.thing[plain] then return bound('thing', on, plain) end
	return command('thing.get', on, name)
end
Thing.__newindex = function(on, name, value) command('thing.set', on, name, value) end
Thing.__eq = function(a, b) return rawget(a, 'guid') == rawget(b, 'guid') end
Thing.__tostring = function(on) return on.name .. ' (' .. rawget(on, 'guid') .. ')' end

function __thing(guid)
	if not things[guid] then things[guid] = setmetatable({ guid = guid, thing = {} }, Thing) end
	return things[guid]
end

Person.__index = function(on, name)
	if known.person[name] then return bound('person', on, name) end
	return command('person.get', on, name)
end
Person.__newindex = function(on, name, value) command('person.set', on, name, value) end
Person.__eq = function(a, b) return rawget(a, 'color') == rawget(b, 'color') end

function __player(color)
	if not players[color] then
		players[color] = setmetatable({ color = color, person = {} }, Person)
	end
	return players[color]
end

-- Vectors and colours: read by letter or by number, as makers do both.
local function kind(name, letters, plain)
	local Kind = {}
	local at = {}
	for i, letter in ipairs(letters) do at[letter] = i end
	Kind.__index = function(on, key) return rawget(on, at[key]) or Kind[key] end
	Kind.__newindex = function(on, key, value) rawset(on, at[key] or key, value) end
	-- As in that game, whoever goes through one gets its letters.
	Kind.__pairs = function(on)
		local i = 0
		return function()
			i = i + 1
			if letters[i] then return letters[i], on[i] end
		end
	end
	Kind.equals = function(a, b, margin)
		local apart = 0
		for i = 1, #letters do apart = apart + (a[i] - b[i]) ^ 2 end
		return apart <= (margin or #letters == 3 and 0.03 or 0.01) ^ 2
	end
	Kind.__eq = function(a, b) return Kind.equals(a, b) end
	Kind.__tostring = function(on)
		local parts = {}
		for i, letter in ipairs(letters) do
			parts[i] = (#letters == 3 and '' or letter .. ' = ') .. tostring(on[i])
		end
		return name .. ': { ' .. table.concat(parts, ', ') .. ' }'
	end
	Kind.dump = function(on, prefix)
		return (prefix and prefix .. ': ' or '') .. tostring(on):sub(#name + 3)
	end
	Kind.new = function(first, ...)
		local from = type(first) == 'table' and first or { first, ... }
		local out = {}
		for i, letter in ipairs(letters) do out[i] = from[i] or from[letter] or plain[i] end
		return setmetatable(out, Kind)
	end
	Kind.copy = function(on) return Kind.new(on) end
	Kind.get = function(on) return table.unpack(on) end
	Kind.set = function(on, ...)
		local to = type(...) == 'table' and Kind.new(...) or { ... }
		for i = 1, #letters do on[i] = to[i] or on[i] end
		return on
	end
	Kind.setAt = function(on, key, value) on[key] = value return on end
	Kind.lerp = function(a, b, t)
		local out = {}
		for i = 1, #letters do out[i] = a[i] + (b[i] - a[i]) * t end
		return Kind.new(out)
	end
	return Kind, setmetatable(Kind, { __call = function(_, ...) return Kind.new(...) end })
end

Vector = kind('Vector', { 'x', 'y', 'z' }, { 0, 0, 0 })
-- Some scripts, such as Yahtzee Fully Scripted's (Workshop 2071922761), write it small.
vector = Vector
local function each(f)
	return function(a, b)
		local out = {}
		for i = 1, 3 do
			out[i] = f(type(a) == 'number' and a or a[i], type(b) == 'number' and b or b[i])
		end
		return Vector.new(out)
	end
end
Vector.__add = each(function(a, b) return a + b end)
Vector.__sub = each(function(a, b) return a - b end)
Vector.__mul = each(function(a, b) return a * b end)
Vector.__div = each(function(a, b) return a / b end)
Vector.__unm = function(a) return a * -1 end
Vector.add = function(a, b) return a:set(a + Vector.new(b)) end
Vector.sub = function(a, b) return a:set(a - Vector.new(b)) end
Vector.scale = function(a, ...)
	local by = select('#', ...) == 1 and type(...) == 'number' and { ..., ..., ... } or { ... }
	return a:set(a * Vector.new(table.unpack(by)))
end
Vector.dot = function(a, b) return a[1] * b[1] + a[2] * b[2] + a[3] * b[3] end
Vector.sqrMagnitude = function(a) return a:dot(a) end
Vector.magnitude = function(a) return math.sqrt(a:dot(a)) end
Vector.distance = function(a, b) return (a - Vector.new(b)):magnitude() end
Vector.sqrDistance = function(a, b) return (a - Vector.new(b)):sqrMagnitude() end
Vector.normalized = function(a)
	local long = a:magnitude()
	return long == 0 and a:copy() or a / long
end
Vector.normalize = function(a) return a:set(a:normalized()) end
Vector.inverse = function(a) return a:set(-a) end
Vector.heading = function(a, axis)
	local over = {
		x = math.deg(math.atan(a[3], a[2])),
		y = math.deg(math.atan(a[1], a[3])),
		z = math.deg(math.atan(a[1], a[2]))
	}
	if axis then return over[axis] end
	return over.x, over.y, over.z
end
Vector.string = Vector.dump
Vector.min = each(math.min)
Vector.max = each(math.max)
Vector.reciprocal = function(a) return 1 / a end
Vector.cross = function(a, b)
	return Vector.new(a[2] * b[3] - a[3] * b[2], a[3] * b[1] - a[1] * b[3], a[1] * b[2] - a[2] * b[1])
end
Vector.angle = function(a, b)
	local long = a:magnitude() * b:magnitude()
	return long == 0 and 0 or math.deg(math.acos(math.max(-1, math.min(1, a:dot(b) / long))))
end
Vector.clamp = function(a, most)
	local long = a:magnitude()
	return long > most and a:scale(most / long) or a
end
Vector.project = function(a, b)
	local long = Vector.dot(b, b)
	return a:set(long == 0 and b or b * (a:dot(b) / long))
end
Vector.projectOnPlane = function(a, b) return a:sub(a:copy():project(b)) end
Vector.reflect = function(a, b) return a:sub(a:copy():project(b) * 2) end
Vector.moveTowards = function(a, b, most) return a:add(Vector.between(a, b):clamp(most)) end
Vector.rotateOver = function(a, axis, angle)
	local i, j = 1, 3
	if axis == 'x' then i, j = 3, 2 elseif axis == 'z' then i, j = 2, 1 end
	local c, s = math.cos(math.rad(angle)), math.sin(math.rad(angle))
	a[i], a[j] = a[i] * c + a[j] * s, a[j] * c - a[i] * s
	return a
end
Vector.between = function(a, b) return Vector.new(b) - a end

Color = kind('Color', { 'r', 'g', 'b', 'a' }, { 0, 0, 0, 1 })
Color.fromString = function(name) return Color[name] end
Color.fromHex = function(hex)
	local out = {}
	for pair in hex:gsub('^#', ''):gmatch('%x%x') do out[#out + 1] = tonumber(pair, 16) / 255 end
	return Color.new(out)
end
Color.toHex = function(on, alpha)
	local out = ''
	for i = 1, alpha and 4 or 3 do
		out = out .. string.format('%02x', math.floor(on[i] * 255 + 0.5))
	end
	return out
end
Color.toString = function(on, margin)
	for _, name in ipairs(Color.list) do
		if on:equals(Color[name], margin) then return name end
	end
end
Color.list = {
	'White', 'Brown', 'Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Purple', 'Pink', 'Grey',
	'Black'
}
local added = {}
Color.Add = function(name, colour)
	added[name:lower()] = Color.new(colour)
	Color.list[#Color.list + 1] = name
end
setmetatable(Color, {
	__call = function(_, ...) return Color.new(...) end,
	__index = function(_, name)
		local own = type(name) == 'string' and added[name:lower()]
		if own then return own:copy() end
		local found = type(name) == 'string' and command('stringColorToRGB', name)
		return found and Color.new(found) or nil
	end
})
__vector, __color = Vector.new, Color.new

-- The global commands, each under its own name or in its own group.
local function group(name)
	return setmetatable({}, {
		__index = function(_, key)
			local plain = uncapped(key)
			if plain and known.group[name .. '.' .. plain] then key = plain end
			if known.group[name .. '.' .. key] then
				return function(...) return command(name .. '.' .. key, ...) end
			end
			local value = command('group.get', name, key)
			if value == nil and tostring(key):match('^%l+%u') then return function() end end
			return value
		end,
		__newindex = function(_, key, value) command('group.set', name, key, value) end
	})
end
for name in pairs(known.global) do
	_G[name] = _G[name] or function(...) return command(name, ...) end
end
for _, name in ipairs(known.groups) do _G[name] = group(name) end
-- These are called with a colon by some makers and with a dot by others.
for _, name in ipairs(known.groups) do
	local at, inner = _G[name], getmetatable(_G[name]).__index
	getmetatable(at).__index = function(on, key)
		local found = inner(on, key)
		if type(found) ~= 'function' then return found end
		return function(first, ...)
			if rawequal(first, at) then return found(...) end
			return found(first, ...)
		end
	end
end

Player = setmetatable({}, {
	__index = function(_, name)
		if known.group['Player.' .. tostring(name)] then
			return function() return command('Player.' .. name) end
		end
		return command('Player.at', name)
	end
})

-- An object or a player is userdata there, and makers ask for that to tell one from a GUID.
local plainly = type
function type(...)
	local kind = plainly(...)
	local meta = kind == 'table' and getmetatable((...))
	return (meta == Thing or meta == Person) and 'userdata' or kind
end

local words = tostring
function print(...)
	local out = {}
	for i = 1, select('#', ...) do out[i] = words((select(i, ...))) end
	command('print', table.concat(out, '\t'))
end
log = print
unpack = table.unpack
table.getn = function(t) return #t end
math.pow = function(a, b) return a ^ b end
math.atan2 = math.atan
math.mod = math.fmod
string.gfind = string.gmatch
-- MoonSharp has one kind of number, a fraction. Lua here has whole numbers too, in 32 bits, that
-- start again past 2147483647, so what may be large is answered as a fraction (dialect.ts), and a
-- fraction is cut down where Lua refuses it.
local random, format, floor, ceil, number = math.random, string.format, math.floor, math.ceil, tonumber
math.floor = function(a) return floor(a) + 0.0 end
math.ceil = function(a) return ceil(a) + 0.0 end
math.random = function(a, b)
	if not a then return random() end
	if not b then a, b = 1, a end
	a, b = math.floor(a), math.floor(b)
	-- Makers number their timers from ranges far larger than 32 bits.
	if b - a >= 2^31 - 1 or b >= 2^31 then return a + math.floor(random() * (b - a + 1)) end
	return random(a, b) + 0.0
end
tonumber = function(text, base)
	local hex = not base and type(text) == 'string' and text:match('^%s*0[xX](%x+)%s*$')
	if hex then text, base = hex, 16 end
	if not base then
		local found = number(text)
		return found and found + 0.0
	end
	if not number(text, base) then return nil end
	local sign, digits = tostring(text):match('^%s*([+-]?)(%w+)')
	local out = 0.0
	for digit in digits:gmatch('.') do
		local value = number(digit, 36)
		if value >= base then return nil end
		out = out * base + value
	end
	return sign == '-' and -out or out
end
-- The same 32 bits, as Lua here holds them: the upper half is below nought.
local function bits(a)
	local all = floor(a) % 2.0^32
	return floor(all >= 2^31 and all - 2^32 or all)
end
string.format = function(how, ...)
	local values, at = { ... }, 0
	how = how:gsub('%%([-+ #0-9.]*)([%a%%])', function(flags, kind)
		if kind == '%' then return nil end
		at = at + 1
		local value = kind:match('[dixXoc]') and tonumber(values[at])
		if not value then return nil end
		value = math.floor(value)
		local large = value >= 2^31 or value < -2^31
		if large and kind:match('[xXo]') then value = bits(value) end
		values[at] = value
		if large and kind:match('[di]') then return '%' .. flags:gsub('%..*', '') .. '.0f' end
	end)
	return format(how, table.unpack(values, 1, select('#', ...)))
end
-- There a list ends at its first gap, and here it may go on past one.
local concat = table.concat
table.concat = function(all, between, from, to)
	if not to then
		to = (from or 1) - 1
		while all[to + 1] ~= nil do to = to + 1 end
	end
	return concat(all, between, from or 1, to)
end
bit32 = {
	band = function(a, b) return (bits(a) & bits(b)) % 2.0^32 end,
	bor = function(a, b) return (bits(a) | bits(b)) % 2.0^32 end,
	bxor = function(a, b) return (bits(a) ~ bits(b)) % 2.0^32 end,
	lshift = function(a, b) return (bits(a) << floor(b)) % 2.0^32 end,
	rshift = function(a, b) return (bits(a) >> floor(b)) % 2.0^32 end
}

-- Each script's own globals: what it doesn't set itself is everyone's.
local shared = _G
local envs = {}
local function env(owner)
	if not envs[owner] then
		local own = setmetatable({}, { __index = shared })
		own._G = own
		own.self = owner == '-1' and Global or __thing(owner)
		envs[owner] = own
	end
	return envs[owner]
end
Global = __thing('-1')
UI = Global.UI

local running = {}
function startLuaCoroutine(owner, name)
	local run = env(rawget(owner, 'guid'))[name]
	if type(run) ~= 'function' then return false end
	running[#running + 1] = coroutine.create(run)
	return true
end

local read = load
function load(text, name, _, own)
	if type(text) == 'function' then
		local parts = {}
		for part in text do parts[#parts + 1] = part end
		text = table.concat(parts)
	end
	return read(command('plain', text), name, 't', own or shared)
end
loadstring = load
dofile, loadfile, collectgarbage, string.dump = nil, nil, function() return 0 end, nil

return {
	open = function(owner, text, name)
		local run, problem = read(text, '=' .. name, 't', env(owner))
		if not run then error(problem, 0) end
		run()
	end,
	forget = function(owner) envs[owner] = nil end,
	call = function(owner, name, ...)
		local run = env(owner)[name]
		if type(run) == 'function' then return run(...) end
	end,
	has = function(owner, name) return type(env(owner)[name]) == 'function' end,
	get = function(owner, name) return env(owner)[name] end,
	set = function(owner, name, value) env(owner)[name] = value end,
	busy = function() return #running > 0 end,
	-- Every routine under way goes on until its next yield; one that fails is over.
	resume = function()
		local now = running
		running = {}
		local problem
		for _, routine in ipairs(now) do
			local went, said = coroutine.resume(routine)
			if not went then problem = problem or said
			elseif coroutine.status(routine) ~= 'dead' then running[#running + 1] = routine end
		end
		if problem then error(problem, 0) end
	end
}
`;
