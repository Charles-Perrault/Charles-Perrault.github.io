// Generated with TeaVM 0.17.0 from Don Hatch's NdSolve.java (MagicCube4D).
// Copyright (c) 2016 Melinda Green and Don Hatch. https://superliminal.com/cube/
// See ndsolve-LICENSE.txt for the upstream and TeaVM licenses.
// TeaVM arraycopy is patched to handle mixed typed-array and reflective array storage.
"use strict";
let $rt_seed = 2463534242,
$rt_nextId = () => {
    let x = $rt_seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    $rt_seed = x;
    return x;
},
$rt_wrapFunction0 = f => function() {
    return f(this);
},
$rt_wrapFunction1 = f => function(p1) {
    return f(this, p1);
},
$rt_wrapFunction2 = f => function(p1, p2) {
    return f(this, p1, p2);
},
$rt_wrapFunction3 = f => function(p1, p2, p3) {
    return f(this, p1, p2, p3);
},
$rt_eraseClinit = target => target.$clinit = () => {
},
$dbg_class = obj => {
    let cls = obj.constructor;
    let arrayDegree = 0;
    while (cls[$rt_meta] && cls[$rt_meta].item) {
        ++arrayDegree;
        cls = cls[$rt_meta].item;
    }
    let clsName = "";
    if (cls[$rt_meta].primitiveKind !== 0) {
        clsName = cls[$rt_meta].name;
    } else {
        clsName = cls[$rt_meta] ? cls[$rt_meta].name || "a/" + cls.name : "@" + cls.name;
    }
    while (arrayDegree-- > 0) {
        clsName += "[]";
    }
    return clsName;
},
$rt_classWithoutFields = superclass => {
    if (superclass === 0) {
        return function() {
        };
    }
    if (superclass === void 0) {
        superclass = $rt_objcls();
    }
    return function() {
        superclass.call(this);
    };
},
$rt_meta = Symbol("teavm_meta"),
$rt_cls = cls => {
    if (cls[$rt_meta].classObject === null) {
        cls[$rt_meta].classObject = jl_Class_createClass(cls);
    }
    return cls[$rt_meta].classObject;
},
$rt_objcls = () => jl_Object,
$rt_exportStaticMethod = f => function() {
    $rt_checkAlive();
    return f.apply(null, arguments);
},
$rt_newClassMetadata = source => {
    return Object.assign({ name: null, binaryName: null, parent: null, superinterfaces: [], modifiers: 0, primitiveKind: 0, itemType: null, arrayType: null, enclosingClass: null, declaringClass: null, simpleName: null, clinit: () => {
    }, constructor: null, enumConstants: () => null, resolvedEnumConstants: null, reflection: null, classObject: null, assignableCache: null, valueToObject: o => o, objectToValue: o => o }, source || {  });
},
$rt_createPrimitiveCls = (name, binaryName, kind, config) => {
    let cls = () => {
    };
    let meta = $rt_newClassMetadata({ name: name, binaryName: binaryName, modifiers: 1 | 1 << 4, primitiveKind: kind });
    cls[$rt_meta] = meta;
    if (typeof config === 'function') {
        config(meta);
    }
    return cls;
},
$rt_booleancls = $rt_createPrimitiveCls("boolean", "Z", 1, meta => {
    {
        meta.valueToObject = o => jl_Boolean_valueOf(o);
    }
}),
$rt_bytecls = $rt_createPrimitiveCls("byte", "B", 2, meta => {
}),
$rt_shortcls = $rt_createPrimitiveCls("short", "S", 3, meta => {
}),
$rt_charcls = $rt_createPrimitiveCls("char", "C", 4, meta => {
    {
        meta.valueToObject = o => jl_Character_valueOf(o);
    }
    {
        meta.objectToValue = o => jl_Character_charValue(o);
    }
}),
$rt_intcls = $rt_createPrimitiveCls("int", "I", 5, meta => {
    {
        meta.valueToObject = o => jl_Integer_valueOf(o);
    }
    {
        meta.objectToValue = o => jl_Integer_intValue(o);
    }
}),
$rt_longcls = $rt_createPrimitiveCls("long", "J", 6, meta => {
}),
$rt_doublecls = $rt_createPrimitiveCls("double", "D", 8, meta => {
}),
$rt_voidcls = $rt_createPrimitiveCls("void", "V", 9, meta => {
    meta.valueToObject = () => null;
}),
$rt_numberConversionBuffer = new ArrayBuffer(16),
$rt_numberConversionDoubleArray = new Float64Array($rt_numberConversionBuffer),
$rt_numberConversionIntArray = new Int32Array($rt_numberConversionBuffer),
$rt_numberConversionLongArray = new BigInt64Array($rt_numberConversionBuffer),
$rt_doubleToRawLongBits = n => {
    $rt_numberConversionDoubleArray[0] = n;
    return $rt_numberConversionLongArray[0];
},
$rt_doubleToInt = n => Math.abs(n) < 2147483648 ? n | 0 : $rt_saturateToInt(n),
$rt_saturateToInt = n => n !== n ? 0 : n > 0 ? 2147483647 :  -2147483648,
$rt_compare = (a, b) => a === b ? 0 : a < b ?  -1 : 1,
$rt_compare_less = (a, b) => a === b ? 0 : a > b ? 1 :  -1,
$rt_imul = Math.imul || function(a, b) {
    let ah = a >>> 16 & 0xFFFF;
    let al = a & 0xFFFF;
    let bh = b >>> 16 & 0xFFFF;
    let bl = b & 0xFFFF;
    return al * bl + (ah * bl + al * bh << 16 >>> 0) | 0;
},
$rt_udiv = (a, b) => (a >>> 0) / (b >>> 0) >>> 0,
$rt_umod = (a, b) => (a >>> 0) % (b >>> 0) >>> 0,
$rt_ucmp = (a, b) => {
    a >>>= 0;
    b >>>= 0;
    return a < b ?  -1 : a > b ? 1 : 0;
},
Long_create = (lo, hi) => {
    $rt_numberConversionIntArray[0] = lo;
    $rt_numberConversionIntArray[1] = hi;
    return $rt_numberConversionLongArray[0];
},
Long_fromInt = val => BigInt(val | 0),
Long_fromNumber = val => {
    if (Math.abs(val) < 9223372036854775808) {
        let t = Math.trunc(val);
        $rt_numberConversionIntArray[0] = t | 0;
        $rt_numberConversionIntArray[1] = Math.floor(t / 4294967296) | 0;
        return $rt_numberConversionLongArray[0];
    }
    return val !== val ? 0n : val > 0 ? 9223372036854775807n :  -9223372036854775808n;
},
Long_toNumber = val => {
    $rt_numberConversionLongArray[0] = val;
    return $rt_numberConversionIntArray[1] * 4294967296 + ($rt_numberConversionIntArray[0] >>> 0);
},
Long_hi = val => {
    $rt_numberConversionLongArray[0] = val;
    return $rt_numberConversionIntArray[1];
},
Long_lo = val => {
    $rt_numberConversionLongArray[0] = val;
    return $rt_numberConversionIntArray[0];
},
Long_asIntN = BigInt.asIntN,
Long_asUintN = BigInt.asUintN,
Long_ucompare = (a, b) => {
    a = BigInt.asUintN(64, a);
    b = BigInt.asUintN(64, b);
    return a < b ?  -1 : a > b ? 1 : 0;
},
Long_pows = function() {
    let result = [];
    let pow = 1n;
    for (let i = 0;i < 64;++i) {
        result.push(BigInt.asIntN(64, pow));
        pow <<= 1n;
    }
    return result;
}(),
Long_shl = (a, b) => BigInt.asIntN(64, a * Long_pows[b & 63]),
Long_shru = (a, b) => {
    b &= 63;
    $rt_numberConversionLongArray[0] = a;
    let lo = $rt_numberConversionIntArray[0];
    let hi = $rt_numberConversionIntArray[1];
    if (b >= 32) {
        lo = hi >>> b - 32;
        hi = 0;
    } else if (b > 0) {
        lo = lo >>> b | hi << 32 - b;
        hi = hi >>> b;
    }
    return Long_create(lo, hi);
},
$rt_createArray = (cls, sz) => {
    let data = new Array(sz);
    data.fill(null);
    return new ($rt_arraycls(cls))(data);
},
$rt_wrapArray = (cls, data) => new ($rt_arraycls(cls))(data);
let $rt_createUnfilledArray = (cls, sz) => new ($rt_arraycls(cls))(new Array(sz)),
$rt_createLongArrayFromData = data => {
    let buffer = new BigInt64Array(data.length);
    buffer.set(data);
    return new $rt_longArrayCls(buffer);
},
$rt_createCharArray = sz => new $rt_charArrayCls(new Uint16Array(sz)),
$rt_createByteArray = sz => new $rt_byteArrayCls(new Int8Array(sz)),
$rt_createShortArrayFromData = data => {
    let buffer = new Int16Array(data.length);
    buffer.set(data);
    return new $rt_shortArrayCls(buffer);
},
$rt_createIntArray = sz => new $rt_intArrayCls(new Int32Array(sz)),
$rt_createIntArrayFromData = data => {
    let buffer = new Int32Array(data.length);
    buffer.set(data);
    return new $rt_intArrayCls(buffer);
},
$rt_createBooleanArray = sz => new $rt_booleanArrayCls(new Int8Array(sz)),
$rt_arraycls = cls => {
    let result = cls[$rt_meta].arrayType;
    if (result === null) {
        function JavaArray(data) {
            ($rt_objcls()).call(this);
            this.data = data;
        }
        JavaArray.prototype = Object.create(($rt_objcls()).prototype);
        JavaArray.prototype.type = cls;
        JavaArray.prototype.constructor = JavaArray;
        JavaArray.prototype.toString = function() {
            let str = "[";
            for (let i = 0;i < this.data.length;++i) {
                if (i > 0) {
                    str += ", ";
                }
                str += this.data[i].toString();
            }
            str += "]";
            return str;
        };
        JavaArray.prototype.$clone = function() {
            let dataCopy;
            if ('slice' in this.data) {
                dataCopy = this.data.slice();
            } else {
                dataCopy = new this.data.constructor(this.data.length);
                for (let i = 0;i < dataCopy.length;++i) {
                    dataCopy[i] = this.data[i];
                }
            }
            return new ($rt_arraycls(this.type))(dataCopy);
        };
        let name = "[" + cls[$rt_meta].binaryName;
        JavaArray[$rt_meta] = $rt_newClassMetadata({ name: name, binaryName: name, parent: $rt_objcls(), itemType: cls });
        result = JavaArray;
        cls[$rt_meta].arrayType = JavaArray;
    }
    return result;
},
$rt_createMultiArray = (cls, dimensions) => {
    let first = 0;
    for (let i = dimensions.length - 1;i >= 0;i = i - 1 | 0) {
        if (dimensions[i] === 0) {
            first = i;
            break;
        }
    }
    if (first > 0) {
        for (let i = 0;i < first;i = i + 1 | 0) {
            cls = $rt_arraycls(cls);
        }
        if (first === dimensions.length - 1) {
            return $rt_createArray(cls, dimensions[first]);
        }
    }
    let arrays = new Array($rt_primitiveArrayCount(dimensions, first));
    let firstDim = dimensions[first] | 0;
    for (let i = 0;i < arrays.length;i = i + 1 | 0) {
        arrays[i] = $rt_createArray(cls, firstDim);
    }
    return $rt_createMultiArrayImpl(cls, arrays, dimensions, first, 0);
},
$rt_createCharMultiArray = dimensions => {
    let arrays = new Array($rt_primitiveArrayCount(dimensions, 0));
    if (arrays.length === 0) {
        return $rt_createMultiArray($rt_charcls, dimensions);
    }
    let firstDim = dimensions[0] | 0;
    for (let i = 0;i < arrays.length;i = i + 1 | 0) {
        arrays[i] = $rt_createCharArray(firstDim);
    }
    return $rt_createMultiArrayImpl($rt_charcls, arrays, dimensions, 0);
},
$rt_createIntMultiArray = dimensions => {
    let arrays = new Array($rt_primitiveArrayCount(dimensions, 0));
    if (arrays.length === 0) {
        return $rt_createMultiArray($rt_intcls, dimensions);
    }
    let firstDim = dimensions[0] | 0;
    for (let i = 0;i < arrays.length;i = i + 1 | 0) {
        arrays[i] = $rt_createIntArray(firstDim);
    }
    return $rt_createMultiArrayImpl($rt_intcls, arrays, dimensions, 0);
},
$rt_primitiveArrayCount = (dimensions, start) => {
    let val = dimensions[start + 1] | 0;
    for (let i = start + 2;i < dimensions.length;i = i + 1 | 0) {
        val = val * (dimensions[i] | 0) | 0;
        if (val === 0) {
            break;
        }
    }
    return val;
},
$rt_createMultiArrayImpl = (cls, arrays, dimensions, start) => {
    let limit = arrays.length;
    for (let i = start + 1 | 0;i < dimensions.length;i = i + 1 | 0) {
        cls = $rt_arraycls(cls);
        let dim = dimensions[i];
        let index = 0;
        let packedIndex = 0;
        while (index < limit) {
            let arr = $rt_createUnfilledArray(cls, dim);
            for (let j = 0;j < dim;j = j + 1 | 0) {
                arr.data[j] = arrays[index];
                index = index + 1 | 0;
            }
            arrays[packedIndex] = arr;
            packedIndex = packedIndex + 1 | 0;
        }
        limit = packedIndex;
    }
    return arrays[0];
},
$rt_arrayGet = (type, array, index) => {
    return type[$rt_meta].itemType[$rt_meta].valueToObject(array.data[index]);
},
$rt_arrayPut = (type, array, index, value) => {
    array.data[index] = type[$rt_meta].itemType[$rt_meta].objectToValue(value);
};
function $rt_arrayLength(array) {
    return array.data.length;
}
let $rt_stringPool_instance,
$rt_stringPool = strings => {
    $rt_stringClassInit();
    $rt_stringPool_instance = new Array(strings.length);
    for (let i = 0;i < strings.length;++i) {
        $rt_stringPool_instance[i] = $rt_intern($rt_str(strings[i]));
    }
},
$rt_s = index => $rt_stringPool_instance[index],
$rt_charArrayToString = (array, offset, count) => {
    let result = "";
    let limit = offset + count;
    if (count <= 16) {
        for (let i = offset;i < limit;i = i + 1 | 0) {
            result += String.fromCharCode(array[i]);
        }
    } else {
        for (let i = offset;i < limit;i = i + 1024 | 0) {
            let next = Math.min(limit, i + 1024 | 0);
            result += String.fromCharCode.apply(null, array.subarray(i, next));
        }
    }
    return result;
},
$rt_str = str => str === null ? null : jl_String__init_0(str),
$rt_ustr = str => str === null ? null : str.$nativeString,
$rt_stringClassInit = () => (() => {})(),
$rt_intern;
{
    $rt_intern = str => str;
}
let $rt_isInstance = (obj, cls) => obj instanceof $rt_objcls() && !!obj.constructor[$rt_meta] && $rt_isAssignable(obj.constructor, cls),
$rt_isAssignable = (from, to) => {
    if (to === $rt_objcls()) {
        return from[$rt_meta].primitiveKind === 0;
    }
    if (from === to) {
        return true;
    }
    let map = from[$rt_meta].assignableCache;
    if (map === null) {
        map = new Map();
        from[$rt_meta].assignableCache = map;
    }
    let cachedResult = map.get(to);
    if (typeof cachedResult !== 'undefined') {
        return cachedResult;
    }
    if (to[$rt_meta].itemType !== null) {
        let result = from[$rt_meta].itemType !== null && $rt_isAssignable(from[$rt_meta].itemType, to[$rt_meta].itemType);
        map.set(to, result);
        return result;
    }
    let parent = from[$rt_meta].parent;
    if (parent !== null && parent !== from) {
        if ($rt_isAssignable(parent, to)) {
            map.set(to, true);
            return true;
        }
    }
    let superinterfaces = from[$rt_meta].superinterfaces;
    for (let i = 0;i < superinterfaces.length;i = i + 1 | 0) {
        if ($rt_isAssignable(superinterfaces[i], to)) {
            map.set(to, true);
            return true;
        }
    }
    map.set(to, false);
    return false;
},
$rt_throw = ex => {
    throw $rt_exception(ex);
},
$rt_javaExceptionProp = Symbol("javaException"),
$rt_exception = ex => {
    if (!ex.$jsException) {
        $rt_fillNativeException(ex);
    }
    return ex.$jsException;
},
$rt_fillNativeException = ex => {
    let javaCause = $rt_throwableCause(ex);
    let jsCause = javaCause !== null ? javaCause.$jsException : void 0;
    let cause = typeof jsCause === "object" ? { cause: jsCause } : void 0;
    let err = new JavaError("Java exception thrown", cause);
    if (typeof Error.captureStackTrace === "function") {
        Error.captureStackTrace(err);
    }
    err[$rt_javaExceptionProp] = ex;
    ex.$jsException = err;
    $rt_fillStack(err, ex);
},
$rt_fillStack = (err, ex) => {
    if (typeof $rt_decodeStack === "function" && err.stack) {
        let stack = $rt_decodeStack(err.stack);
        let javaStack = $rt_createArray($rt_stecls(), stack.length);
        let elem;
        let noStack = false;
        for (let i = 0;i < stack.length;++i) {
            let element = stack[i];
            elem = $rt_createStackElement($rt_str(element.className), $rt_str(element.methodName), $rt_str(element.fileName), element.lineNumber);
            if (elem == null) {
                noStack = true;
                break;
            }
            javaStack.data[i] = elem;
        }
        if (!noStack) {
            $rt_setStack(ex, javaStack);
        }
    }
},
JavaError;
if (typeof Reflect === 'object') {
    let defaultMessage = Symbol("defaultMessage");
    JavaError = function JavaError(message, cause) {
        let self = Reflect.construct(Error, [void 0, cause], JavaError);
        Object.setPrototypeOf(self, JavaError.prototype);
        self[defaultMessage] = message;
        return self;
    }
    ;
    JavaError.prototype = Object.create(Error.prototype, { constructor: { configurable: true, writable: true, value: JavaError }, message: { get() {
        if ($rt_exitCode !== null) {
            return this[defaultMessage];
        }
        try {
            let javaException = this[$rt_javaExceptionProp];
            if (typeof javaException === 'object') {
                let javaMessage = $rt_throwableMessage(javaException);
                if (typeof javaMessage === "object") {
                    return javaMessage !== null ? javaMessage.toString() : null;
                }
            }
            return this[defaultMessage];
        } catch (e){
            return "Exception occurred trying to extract Java exception message: " + e;
        }
    } } });
} else {
    JavaError = Error;
}
let $rt_wrapException = err => {
    if ($rt_exitCode !== null) {
        throw err;
    }
    let ex = err[$rt_javaExceptionProp];
    if (!ex) {
        ex = $rt_createException($rt_str("(JavaScript) " + err.toString()));
        err[$rt_javaExceptionProp] = ex;
        ex.$jsException = err;
        $rt_fillStack(err, ex);
    }
    return ex;
},
$rt_createException = message => jl_RuntimeException__init_1(message),
$rt_throwableMessage = t => jl_Throwable_getMessage(t),
$rt_throwableCause = t => jl_Throwable_getCause(t),
$rt_stecls = () => $rt_objcls(),
$rt_createStackElement = (className, methodName, fileName, lineNumber) => {
    {
        return null;
    }
},
$rt_setStack = (e, stack) => {
},
$rt_exitCode = null,
$rt_ExitError = (() => {
    let message = code => "TeaVM module was terminated with exit code " + code;
    let ExitError;
    if (typeof Reflect === 'object') {
        ExitError = function ExitError(exitCode) {
            let self = Reflect.construct(Error, [message(exitCode)], ExitError);
            Object.setPrototypeOf(self, ExitError.prototype);
            self.exitCode = exitCode;
            return self;
        };
        ExitError.prototype = Object.create(Error.prototype, { constructor: { configurable: true, writable: true, value: ExitError }, name: { configurable: true, writable: true, value: "TeaVMExitError" } });
    } else {
        ExitError = function ExitError(exitCode) {
            let self = new Error(message(exitCode));
            self.name = "TeaVMExitError";
            self.exitCode = exitCode;
            return self;
        };
    }
    return ExitError;
})(),
$rt_checkAlive = () => {
    if ($rt_exitCode !== null) {
        throw new $rt_ExitError($rt_exitCode);
    }
},
$rt_createOutputFunction = outputFunction => {
    let buffer = "";
    return msg => {
        let index = 0;
        while (true) {
            let next = msg.indexOf('\n', index);
            if (next < 0) {
                break;
            }
            outputFunction(buffer + msg.substring(index, next));
            buffer = "";
            index = next + 1;
        }
        buffer += msg.substring(index);
    };
},
$rt_putStdout = typeof $rt_putStdoutCustom === "function" ? $rt_putStdoutCustom : typeof console === "object" ? $rt_createOutputFunction(msg => console.info(msg)) : (() => {
}),
$rt_putStderr = typeof $rt_putStderrCustom === "function" ? $rt_putStderrCustom : typeof console === "object" ? $rt_createOutputFunction(msg => console.error(msg)) : (() => {
}),
$rt_packageData = null,
$rt_packages = data => {
    let i = 0;
    let packages = new Array(data.length);
    for (let j = 0;j < data.length;++j) {
        let prefixIndex = data[i++];
        let prefix = prefixIndex >= 0 ? packages[prefixIndex] : "";
        packages[j] = prefix + data[i++] + ".";
    }
    $rt_packageData = packages;
},
$rt_allClasses = [],
$rt_metadata = data => {
    let packages = $rt_packageData;
    let i = 0;
    while (i < data.length) {
        let cls = data[i++];
        $rt_allClasses.push(cls);
        let m = $rt_newClassMetadata();
        cls[$rt_meta] = m;
        let className = data[i++];
        m.name = className !== 0 ? className : null;
        if (m.name !== null) {
            let packageIndex = data[i++];
            if (packageIndex >= 0) {
                m.name = packages[packageIndex] + m.name;
            }
        }
        m.binaryName = "L" + m.name + ";";
        let superclass = data[i++];
        m.parent = superclass !== 0 ? superclass : null;
        m.superinterfaces = data[i++];
        if (m.parent) {
            cls.prototype = Object.create(m.parent.prototype);
        } else {
            cls.prototype = {  };
        }
        cls.prototype.constructor = cls;
        m.modifiers = data[i++];
        m.primitiveKind = 0;
        if ((m.modifiers & 1 << 9) !== 0) {
            m.parent = null;
        }
        let innerClassInfo = data[i++];
        if (innerClassInfo !== 0) {
            let enclosingClass = innerClassInfo[0];
            m.enclosingClass = enclosingClass !== 0 ? enclosingClass : null;
            let declaringClass = innerClassInfo[1];
            m.declaringClass = declaringClass !== 0 ? declaringClass : null;
            let simpleName = innerClassInfo[2];
            m.simpleName = simpleName !== 0 ? simpleName : null;
        }
        let clinit = data[i++];
        m.clinit = clinit !== 0 ? (() => {
            m.clinit = () => {
            };
            clinit();
        }) : (() => {
        });
        let virtualMethods = data[i++];
        if (virtualMethods !== 0) {
            for (let j = 0;j < virtualMethods.length;j += 2) {
                let name = virtualMethods[j];
                let func = virtualMethods[j + 1];
                if (typeof name === 'string') {
                    name = [name];
                }
                for (let k = 0;k < name.length;++k) {
                    cls.prototype[name[k]] = func;
                }
            }
        }
    }
};
function jl_Object() {
    this.$id$ = 0;
}
let jl_Object__init_0 = $this => {
    return;
},
jl_Object__init_ = () => {
    let var_0 = new jl_Object();
    jl_Object__init_0(var_0);
    return var_0;
},
jl_Object_getClass = $this => {
    return $rt_cls(jl_Object_getObjectClassInfo($this));
},
jl_Object_getObjectClassInfo = var$1 => {
    return var$1.constructor;
},
jl_Object_toString = $this => {
    let var$1, var$2, var$3, var$4, var$5, var$6, var$7, var$8, var$9, var$10;
    var$1 = jl_Class_getName(jl_Object_getClass($this));
    var$2 = $this;
    if (!var$2.$id$)
        var$2.$id$ = $rt_nextId();
    var$3 = $this.$id$;
    if (var$3) {
        if (var$3) {
            var$4 = 0;
            var$5 = var$3 >>> 16 | 0;
            if (!var$5)
                var$5 = var$3;
            else
                var$4 = 16;
            var$6 = var$5 >>> 8 | 0;
            if (var$6)
                var$4 = var$4 | 8;
            else
                var$6 = var$5;
            var$5 = var$6 >>> 4 | 0;
            if (var$5)
                var$4 = var$4 | 4;
            else
                var$5 = var$6;
            var$6 = var$5 >>> 2 | 0;
            if (var$6)
                var$4 = var$4 | 2;
            else
                var$6 = var$5;
            if (var$6 >>> 1 | 0)
                var$4 = var$4 | 1;
            var$5 = (32 - var$4 | 0) - 1 | 0;
        } else
            var$5 = 32;
        var$5 = (((32 - var$5 | 0) + 4 | 0) - 1 | 0) / 4 | 0;
        var$7 = $rt_createCharArray(var$5);
        var$8 = var$7.data;
        var$4 = (var$5 - 1 | 0) * 4 | 0;
        var$6 = 0;
        while (var$4 >= 0) {
            var$9 = var$6 + 1 | 0;
            var$8[var$6] = jl_Character_forDigit((var$3 >>> var$4 | 0) & 15, 16);
            var$4 = var$4 - 4 | 0;
            var$6 = var$9;
        }
        var$10 = jl_String__init_3(var$7);
    } else
        var$10 = $rt_s(0);
    var$2 = new jl_StringBuilder;
    jl_AbstractStringBuilder__init_(var$2);
    jl_AbstractStringBuilder_append1(var$2, var$1);
    jl_AbstractStringBuilder_append0(var$2, 64);
    jl_AbstractStringBuilder_append1(var$2, var$10);
    return jl_AbstractStringBuilder_toString(var$2);
},
ji_Serializable = $rt_classWithoutFields(0),
jl_Comparable = $rt_classWithoutFields(0),
jl_CharSequence = $rt_classWithoutFields(0);
function jl_String() {
    jl_Object.call(this);
    this.$hashCode0 = 0;
}
let jl_String_EMPTY_CHARS = null,
jl_String_EMPTY = null,
jl_String_CASE_INSENSITIVE_ORDER = null,
jl_String__init_ = ($this, $characters) => {
    $this.$nativeString = $rt_charArrayToString($characters.data, 0, $characters.data.length);
},
jl_String__init_3 = var_0 => {
    let var_1 = new jl_String();
    jl_String__init_(var_1, var_0);
    return var_1;
},
jl_String__init_4 = (var$0, var$1) => {
    var$0.$nativeString = var$1;
},
jl_String__init_0 = var_0 => {
    let var_1 = new jl_String();
    jl_String__init_4(var_1, var_0);
    return var_1;
},
jl_String__init_2 = (var$0, var$1, $offset, $count) => {
    let var$4, var$5;
    var$4 = var$1.data.length;
    if ($offset >= 0 && $count >= 0 && $count <= (var$4 - $offset | 0)) {
        var$0.$nativeString = $rt_charArrayToString(var$1.data, $offset, $count);
        return;
    }
    var$5 = new jl_IndexOutOfBoundsException;
    jl_RuntimeException__init_(var$5);
    $rt_throw(var$5);
},
jl_String__init_1 = (var_0, var_1, var_2) => {
    let var_3 = new jl_String();
    jl_String__init_2(var_3, var_0, var_1, var_2);
    return var_3;
},
jl_String_charAt = ($this, $index) => {
    let var$2;
    if ($index >= 0 && $index < $this.$nativeString.length)
        return $this.$nativeString.charCodeAt($index);
    var$2 = new jl_StringIndexOutOfBoundsException;
    jl_RuntimeException__init_(var$2);
    $rt_throw(var$2);
},
jl_String_length = $this => {
    return $this.$nativeString.length;
},
jl_String_isEmpty = $this => {
    return !$this.$nativeString.length ? 1 : 0;
},
jl_String_indexOf = ($this, $ch, $fromIndex) => {
    let $i, $hi, $lo, $bmpChar;
    $i = jl_Math_max(0, $fromIndex);
    if ($ch >= 65536) {
        $hi = (55296 | ($ch - 65536 | 0) >> 10 & 1023) & 65535;
        $lo = (56320 | $ch & 1023) & 65535;
        while (true) {
            if ($i >= ($this.$nativeString.length - 1 | 0))
                return (-1);
            if ($this.$nativeString.charCodeAt($i) == $hi && $this.$nativeString.charCodeAt(($i + 1 | 0)) == $lo)
                break;
            $i = $i + 1 | 0;
        }
        return $i;
    }
    $bmpChar = $ch & 65535;
    while (true) {
        if ($i >= $this.$nativeString.length)
            return (-1);
        if ($this.$nativeString.charCodeAt($i) == $bmpChar)
            break;
        $i = $i + 1 | 0;
    }
    return $i;
},
jl_String_substring = ($this, $beginIndex, $endIndex) => {
    let $length, var$4, var$5;
    $length = $this.$nativeString.length;
    var$4 = $rt_compare($beginIndex, $endIndex);
    if (var$4) {
        if (!$beginIndex && $endIndex == $length)
            return $this;
        if ($beginIndex >= 0 && var$4 <= 0 && $endIndex <= $length)
            return jl_String__init_0($this.$nativeString.substring($beginIndex, $endIndex));
        var$5 = new jl_StringIndexOutOfBoundsException;
        jl_RuntimeException__init_(var$5);
        $rt_throw(var$5);
    }
    return jl_String_EMPTY;
},
jl_String_trim = $this => {
    let $lower, $upper;
    $lower = 0;
    $upper = $this.$nativeString.length - 1 | 0;
    a: {
        while ($lower <= $upper) {
            if ($this.$nativeString.charCodeAt($lower) > 32)
                break a;
            $lower = $lower + 1 | 0;
        }
    }
    while ($lower <= $upper && $this.$nativeString.charCodeAt($upper) <= 32) {
        $upper = $upper + (-1) | 0;
    }
    return jl_String_substring($this, $lower, $upper + 1 | 0);
},
jl_String_toString = $this => {
    return $this;
},
jl_String_toCharArray = $this => {
    let $array, var$2, $i, var$4;
    $array = $rt_createCharArray($this.$nativeString.length);
    var$2 = $array.data;
    $i = 0;
    var$4 = var$2.length;
    while ($i < var$4) {
        var$2[$i] = $this.$nativeString.charCodeAt($i);
        $i = $i + 1 | 0;
    }
    return $array;
},
jl_String_valueOf = $obj => {
    return $obj !== null ? $obj : $rt_s(1);
},
jl_String_valueOf0 = $i => {
    let var$2;
    var$2 = new jl_StringBuilder;
    jl_AbstractStringBuilder__init_(var$2);
    return jl_AbstractStringBuilder_toString(jl_StringBuilder_append0(var$2, $i));
},
jl_String_equals = ($this, $other) => {
    let $str;
    if ($this !== $other) {
        if ($other instanceof jl_String) {
            $str = $other;
            return $this.$nativeString === $str.$nativeString ? 1 : 0;
        }
        return 0;
    }
    return 1;
},
jl_String_hashCode = $this => {
    let $i;
    a: {
        if (!$this.$hashCode0) {
            $i = 0;
            while (true) {
                if ($i >= $this.$nativeString.length)
                    break a;
                $this.$hashCode0 = (31 * $this.$hashCode0 | 0) + $this.$nativeString.charCodeAt($i) | 0;
                $i = $i + 1 | 0;
            }
        }
    }
    return $this.$hashCode0;
},
jl_String_splitByChar = ($this, $ch, $maxCount) => {
    let $length, $count, $pos, $result, var$7, $start, $i;
    $length = $this.$nativeString.length;
    if ($length) {
        if (!$maxCount) {
            while ($length > 0 && jl_String_charAt($this, $length - 1 | 0) == $ch) {
                $length = $length + (-1) | 0;
            }
            if (!$length)
                return $rt_createArray(jl_String, 0);
        }
        if ($maxCount <= 0)
            $maxCount = 2147483647;
        $count = 1;
        $pos = jl_String_indexOf($this, $ch, 0);
        while ($pos >= 0 && $pos < $length && $count < $maxCount) {
            $count = $count + 1 | 0;
            $pos = jl_String_indexOf($this, $ch, $pos + 1 | 0);
        }
        $result = $rt_createArray(jl_String, $count);
        var$7 = $result.data;
        $start = 0;
        $i = 0;
        while (true) {
            $maxCount = $count - 1 | 0;
            if ($i >= $maxCount)
                break;
            $pos = jl_String_indexOf($this, $ch, $start);
            var$7[$i] = jl_String_substring($this, $start, $pos);
            $start = $pos + 1 | 0;
            $i = $i + 1 | 0;
        }
        var$7[$maxCount] = jl_String_substring($this, $start, $length);
        return $result;
    }
    var$7 = $rt_createArray(jl_String, 1);
    var$7.data[0] = $rt_s(2);
    return var$7;
},
jl_String__clinit_ = () => {
    let var$1;
    jl_String_EMPTY_CHARS = $rt_createCharArray(0);
    var$1 = new jl_String;
    var$1.$nativeString = "";
    jl_String_EMPTY = var$1;
    jl_String_CASE_INSENSITIVE_ORDER = new jl_String$_clinit_$lambda$_123_0;
},
jlr_AnnotatedElement = $rt_classWithoutFields(0),
jlr_GenericDeclaration = $rt_classWithoutFields(0),
jlr_Type = $rt_classWithoutFields(0);
function jl_Class() {
    let a = this; jl_Object.call(a);
    a.$flags = 0;
    a.$classInfo = null;
    a.$name = null;
}
let jl_Class_createClass = $classInfo => {
    let var$2;
    var$2 = new jl_Class;
    var$2.$classInfo = $classInfo;
    return var$2;
},
jl_Class_getName = $this => {
    let var$1, $metadataName, $result, $itemType, $itemName;
    var$1 = $this.$flags;
    if (!(var$1 & 1)) {
        $this.$flags = var$1 | 1;
        $metadataName = $this.$classInfo[$rt_meta].name;
        $result = $metadataName !== null ? $rt_str($metadataName) : null;
        if ($result === null) {
            $itemType = $this.$classInfo[$rt_meta].itemType;
            if ($itemType !== null) {
                $itemName = jl_Class_getName($rt_cls($itemType));
                if ($itemName !== null) {
                    if ($itemType[$rt_meta].itemType === null) {
                        $metadataName = new jl_StringBuilder;
                        jl_AbstractStringBuilder__init_($metadataName);
                        jl_AbstractStringBuilder_append1($metadataName, $rt_s(3));
                        jl_AbstractStringBuilder_append1($metadataName, $itemName);
                        jl_AbstractStringBuilder_append0($metadataName, 59);
                        $result = jl_AbstractStringBuilder_toString($metadataName);
                    } else {
                        $metadataName = new jl_StringBuilder;
                        jl_AbstractStringBuilder__init_($metadataName);
                        jl_AbstractStringBuilder_append0($metadataName, 91);
                        jl_AbstractStringBuilder_append1($metadataName, $itemName);
                        $result = jl_AbstractStringBuilder_toString($metadataName);
                    }
                }
            }
        }
        $this.$name = $result;
    }
    return $this.$name;
},
jl_Class_isPrimitive = $this => {
    return $this.$classInfo[$rt_meta].primitiveKind ? 1 : 0;
},
jl_Class_isArray = $this => {
    return $this.$classInfo[$rt_meta].itemType !== null ? 1 : 0;
},
jl_Class_getComponentType = $this => {
    let $itemTypeInfo;
    $itemTypeInfo = $this.$classInfo[$rt_meta].itemType;
    return $itemTypeInfo !== null ? $rt_cls($itemTypeInfo) : null;
},
jl_Number = $rt_classWithoutFields();
function jl_Integer() {
    jl_Number.call(this);
    this.$value0 = 0;
}
let jl_Integer_TYPE = null,
jl_Integer_integerCache = null,
jl_Integer__init_0 = ($this, $value) => {
    $this.$value0 = $value;
},
jl_Integer__init_ = var_0 => {
    let var_1 = new jl_Integer();
    jl_Integer__init_0(var_1, var_0);
    return var_1;
},
jl_Integer_toString = $i => {
    return (jl_AbstractStringBuilder_append2(jl_AbstractStringBuilder__init_1(20), $i, 10)).$toString();
},
jl_Integer_parseIntImpl = ($s, $beginIndex, $endIndex, $radix) => {
    let $negative, $digit, $value, $maxValue, var$9, var$10, var$11, var$12;
    if ($beginIndex != $endIndex) {
        if ($radix >= 2 && $radix <= 36) {
            a: {
                $negative = 0;
                $s = $s;
                switch (jl_String_charAt($s, $beginIndex)) {
                    case 43:
                        $digit = $beginIndex + 1 | 0;
                        break a;
                    case 45:
                        $negative = 1;
                        $digit = $beginIndex + 1 | 0;
                        break a;
                    default:
                }
                $digit = $beginIndex;
            }
            $value = 0;
            $maxValue = 1 + (2147483647 / $radix | 0) | 0;
            if ($digit != $endIndex) {
                while ($digit < $endIndex) {
                    var$9 = $digit + 1 | 0;
                    $digit = jl_String_charAt($s, $digit);
                    $digit = $digit >= 48 && $digit <= 57 ? $digit - 48 | 0 : $digit >= 97 && $digit <= 122 ? ($digit - 97 | 0) + 10 | 0 : $digit >= 65 && $digit <= 90 ? ($digit - 65 | 0) + 10 | 0 : (-1);
                    if ($digit < 0) {
                        var$10 = new jl_NumberFormatException;
                        $s = jl_String_valueOf(jl_String_substring($s, $beginIndex, $endIndex));
                        var$11 = new jl_StringBuilder;
                        jl_AbstractStringBuilder__init_(var$11);
                        jl_AbstractStringBuilder_append1(var$11, $rt_s(4));
                        jl_AbstractStringBuilder_append1(var$11, $s);
                        jl_Throwable__init_(var$10, jl_AbstractStringBuilder_toString(var$11));
                        $rt_throw(var$10);
                    }
                    if ($digit >= $radix) {
                        var$10 = new jl_NumberFormatException;
                        $s = jl_String_valueOf(jl_String_substring($s, $beginIndex, $endIndex));
                        var$11 = new jl_StringBuilder;
                        jl_AbstractStringBuilder__init_(var$11);
                        jl_AbstractStringBuilder_append1(var$11, $rt_s(5));
                        var$12 = jl_StringBuilder_append0(var$11, $radix);
                        jl_AbstractStringBuilder_append1(var$12, $rt_s(6));
                        jl_AbstractStringBuilder_append1(var$12, $s);
                        jl_Throwable__init_(var$10, jl_AbstractStringBuilder_toString(var$11));
                        $rt_throw(var$10);
                    }
                    if ($value > $maxValue) {
                        $s = new jl_NumberFormatException;
                        jl_Throwable__init_($s, $rt_s(7));
                        $rt_throw($s);
                    }
                    $value = $rt_imul($radix, $value) + $digit | 0;
                    if ($value < 0) {
                        if (var$9 == $endIndex && $value == (-2147483648) && $negative)
                            return (-2147483648);
                        var$10 = new jl_NumberFormatException;
                        $s = jl_String_valueOf(jl_String_substring($s, $beginIndex, $endIndex));
                        var$11 = new jl_StringBuilder;
                        jl_AbstractStringBuilder__init_(var$11);
                        jl_AbstractStringBuilder_append1(var$11, $rt_s(8));
                        jl_AbstractStringBuilder_append1(var$11, $s);
                        jl_Throwable__init_(var$10, jl_AbstractStringBuilder_toString(var$11));
                        $rt_throw(var$10);
                    }
                    $digit = var$9;
                }
                if ($negative)
                    $value =  -$value | 0;
                return $value;
            }
            $s = new jl_NumberFormatException;
            jl_RuntimeException__init_($s);
            $rt_throw($s);
        }
        $s = new jl_NumberFormatException;
        var$10 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$10);
        jl_AbstractStringBuilder_append1(var$10, $rt_s(9));
        jl_StringBuilder_append0(var$10, $radix);
        jl_Throwable__init_($s, jl_AbstractStringBuilder_toString(var$10));
        $rt_throw($s);
    }
    $s = new jl_NumberFormatException;
    jl_Throwable__init_($s, $rt_s(10));
    $rt_throw($s);
},
jl_Integer_parseInt = $s => {
    if ($s === null) {
        $s = new jl_NumberFormatException;
        jl_Throwable__init_($s, $rt_s(11));
        $rt_throw($s);
    }
    return jl_Integer_parseIntImpl($s, 0, $s.$nativeString.length, 10);
},
jl_Integer_valueOf = $i => {
    let var$2, var$3;
    if ($i >= (-128) && $i <= 127) {
        a: {
            if (jl_Integer_integerCache === null) {
                jl_Integer_integerCache = $rt_createArray(jl_Integer, 256);
                var$2 = 0;
                while (true) {
                    var$3 = jl_Integer_integerCache.data;
                    if (var$2 >= var$3.length)
                        break a;
                    var$3[var$2] = jl_Integer__init_(var$2 - 128 | 0);
                    var$2 = var$2 + 1 | 0;
                }
            }
        }
        return jl_Integer_integerCache.data[$i + 128 | 0];
    }
    return jl_Integer__init_($i);
},
jl_Integer_intValue = $this => {
    return $this.$value0;
},
jl_Integer_toString0 = $this => {
    return jl_Integer_toString($this.$value0);
},
jl_Integer__clinit_ = () => {
    jl_Integer_TYPE = $rt_cls($rt_intcls);
};
function jl_AbstractStringBuilder() {
    let a = this; jl_Object.call(a);
    a.$buffer = null;
    a.$length0 = 0;
}
let jl_AbstractStringBuilder__init_ = $this => {
    jl_AbstractStringBuilder__init_0($this, 16);
},
jl_AbstractStringBuilder__init_2 = () => {
    let var_0 = new jl_AbstractStringBuilder();
    jl_AbstractStringBuilder__init_(var_0);
    return var_0;
},
jl_AbstractStringBuilder__init_0 = ($this, $capacity) => {
    $this.$buffer = $rt_createCharArray($capacity);
},
jl_AbstractStringBuilder__init_1 = var_0 => {
    let var_1 = new jl_AbstractStringBuilder();
    jl_AbstractStringBuilder__init_0(var_1, var_0);
    return var_1;
},
jl_AbstractStringBuilder_append1 = ($this, $obj) => {
    return $this.$insert($this.$length0, $obj);
},
jl_AbstractStringBuilder_append = ($this, $string) => {
    return $this.$insert0($this.$length0, $string);
},
jl_AbstractStringBuilder_insert = ($this, $index, $string) => {
    let $i, $i_0, var$5, var$6;
    if ($index >= 0 && $index <= $this.$length0) {
        a: {
            if ($string !== null) {
                if (!jl_String_isEmpty($string))
                    break a;
                return $this;
            }
            $string = $rt_s(1);
        }
        $this.$ensureCapacity($this.$length0 + $string.$nativeString.length | 0);
        $i = $this.$length0 - 1 | 0;
        while ($i >= $index) {
            $this.$buffer.data[$i + $string.$nativeString.length | 0] = $this.$buffer.data[$i];
            $i = $i + (-1) | 0;
        }
        $this.$length0 = $this.$length0 + $string.$nativeString.length | 0;
        $i_0 = 0;
        while ($i_0 < $string.$nativeString.length) {
            var$5 = $this.$buffer.data;
            var$6 = $index + 1 | 0;
            var$5[$index] = jl_String_charAt($string, $i_0);
            $i_0 = $i_0 + 1 | 0;
            $index = var$6;
        }
        return $this;
    }
    $string = new jl_StringIndexOutOfBoundsException;
    jl_RuntimeException__init_($string);
    $rt_throw($string);
},
jl_AbstractStringBuilder_append2 = ($this, $value, $radix) => {
    return jl_AbstractStringBuilder_insert2($this, $this.$length0, $value, $radix);
},
jl_AbstractStringBuilder_insert2 = ($this, $target, $value, $radix) => {
    let $positive, var$5, var$6, $pos, $sz, $posLimit, var$10;
    $positive = 1;
    if ($value < 0) {
        $positive = 0;
        $value =  -$value | 0;
    }
    a: {
        if ($rt_ucmp($value, $radix) < 0) {
            if (!$positive) {
                jl_AbstractStringBuilder_insertSpace($this, $target, $target + 2 | 0);
                var$5 = $this.$buffer.data;
                var$6 = $target + 1 | 0;
                var$5[$target] = 45;
                $target = var$6;
            } else
                jl_AbstractStringBuilder_insertSpace($this, $target, $target + 1 | 0);
            $this.$buffer.data[$target] = jl_Character_forDigit($value, $radix);
        } else {
            $pos = 1;
            $sz = 1;
            $posLimit = $rt_udiv((-1), $radix);
            b: {
                while (true) {
                    var$10 = $rt_imul($pos, $radix);
                    if ($rt_ucmp(var$10, $value) > 0) {
                        var$10 = $pos;
                        break b;
                    }
                    $sz = $sz + 1 | 0;
                    if ($rt_ucmp(var$10, $posLimit) > 0)
                        break;
                    $pos = var$10;
                }
            }
            if (!$positive)
                $sz = $sz + 1 | 0;
            jl_AbstractStringBuilder_insertSpace($this, $target, $target + $sz | 0);
            if (!$positive) {
                var$5 = $this.$buffer.data;
                $positive = $target + 1 | 0;
                var$5[$target] = 45;
            } else
                $positive = $target;
            while (true) {
                if (!var$10)
                    break a;
                var$5 = $this.$buffer.data;
                $target = $positive + 1 | 0;
                var$5[$positive] = jl_Character_forDigit($rt_udiv($value, var$10), $radix);
                $value = $rt_umod($value, var$10);
                var$10 = $rt_udiv(var$10, $radix);
                $positive = $target;
            }
        }
    }
    return $this;
},
jl_AbstractStringBuilder_insert3 = ($this, $target, $value) => {
    let $exp, $number, $mantissa, $negative, $intPart, $sz, $mantissaHi, $mantissaLo, $digits, $zeros, $leadingZeros, $leadingZero, var$15, $pos, $lowPart, $intDigit, $i;
    $exp = $rt_compare_less($value, 0.0);
    if ($exp) {
        if (!(isNaN($value) ? 1 : 0)) {
            if (!jl_Double_isInfinite($value)) {
                $number = jl_AbstractStringBuilder$Constants_doubleAnalysisResult;
                otcit_DoubleAnalyzer_analyze($value, $number);
                $mantissa = $number.$mantissa;
                $exp = $number.$exponent;
                $negative = $number.$sign;
                $intPart = 1;
                $sz = 1;
                if ($negative)
                    $sz = 2;
                $mantissaHi = Long_lo(Long_asIntN(64, $mantissa / 1000000000n));
                $mantissaLo = Long_lo(Long_asIntN(64, $mantissa - Long_asIntN(64, Long_fromInt($mantissaHi) * 1000000000n)));
                $digits = 18;
                $zeros = !$mantissaLo ? 9 + jl_AbstractStringBuilder_trailingDecimalZeros($mantissaHi) | 0 : jl_AbstractStringBuilder_trailingDecimalZeros($mantissaLo);
                if ($zeros > 0)
                    $digits = $digits - $zeros | 0;
                $leadingZeros = 0;
                $leadingZero = 0;
                if ($exp < 7 && $exp >= (-3)) {
                    if ($exp < 0) {
                        $intPart = 0;
                        $leadingZeros = ( -$exp | 0) - 1 | 0;
                        $leadingZero = 1;
                        $sz = $sz + 1 | 0;
                        $exp = 0;
                    } else {
                        $intPart = $exp + 1 | 0;
                        $digits = jl_Math_max($digits, $intPart + 1 | 0);
                        $exp = 0;
                    }
                }
                if ($exp) {
                    $sz = $sz + 2 | 0;
                    if (!($exp > (-10) && $exp < 10))
                        $sz = $sz + 1 | 0;
                    if (!($exp > (-100) && $exp < 100))
                        $sz = $sz + 1 | 0;
                    if ($exp < 0)
                        $sz = $sz + 1 | 0;
                }
                if ($exp && $digits == $intPart)
                    $digits = $digits + 1 | 0;
                jl_AbstractStringBuilder_insertSpace($this, $target, $target + ($sz + ($digits + $leadingZeros | 0) | 0) | 0);
                if ($negative) {
                    var$15 = $this.$buffer.data;
                    $negative = $target + 1 | 0;
                    var$15[$target] = 45;
                } else
                    $negative = $target;
                $pos = 100000000;
                $lowPart = 0;
                if ($leadingZero) {
                    var$15 = $this.$buffer.data;
                    $target = $negative + 1 | 0;
                    var$15[$negative] = 48;
                    $negative = $target + 1 | 0;
                    var$15[$target] = 46;
                    while (true) {
                        $target = $leadingZeros + (-1) | 0;
                        if ($leadingZeros <= 0)
                            break;
                        $intDigit = $negative + 1 | 0;
                        var$15[$negative] = 48;
                        $leadingZeros = $target;
                        $negative = $intDigit;
                    }
                }
                $i = 0;
                while ($i < $digits) {
                    if ($pos > 0) {
                        $intDigit = $mantissaHi / $pos | 0;
                        $mantissaHi = $mantissaHi % $pos | 0;
                        $pos = $pos / 10 | 0;
                        if (!$pos && !$lowPart) {
                            $lowPart = 1;
                            $pos = 100000000;
                            $mantissaHi = $mantissaLo;
                        }
                    } else
                        $intDigit = 0;
                    var$15 = $this.$buffer.data;
                    $target = $negative + 1 | 0;
                    var$15[$negative] = (48 + $intDigit | 0) & 65535;
                    $intPart = $intPart + (-1) | 0;
                    if (!$intPart) {
                        $negative = $target + 1 | 0;
                        var$15[$target] = 46;
                    } else
                        $negative = $target;
                    $i = $i + 1 | 0;
                }
                if ($exp) {
                    var$15 = $this.$buffer.data;
                    $intDigit = $negative + 1 | 0;
                    var$15[$negative] = 69;
                    if ($exp < 0) {
                        $exp =  -$exp | 0;
                        $target = $intDigit + 1 | 0;
                        var$15[$intDigit] = 45;
                    } else
                        $target = $intDigit;
                    if ($exp < 100) {
                        if ($exp >= 10) {
                            $intDigit = $target + 1 | 0;
                            var$15[$target] = (48 + ($exp / 10 | 0) | 0) & 65535;
                        } else
                            $intDigit = $target;
                    } else {
                        $intPart = $target + 1 | 0;
                        var$15[$target] = (48 + ($exp / 100 | 0) | 0) & 65535;
                        $exp = $exp % 100 | 0;
                        $intDigit = $intPart + 1 | 0;
                        var$15[$intPart] = (48 + ($exp / 10 | 0) | 0) & 65535;
                    }
                    var$15[$intDigit] = (48 + ($exp % 10 | 0) | 0) & 65535;
                }
                return $this;
            }
            if ($exp <= 0) {
                jl_AbstractStringBuilder_insertSpace($this, $target, $target + 9 | 0);
                var$15 = $this.$buffer.data;
                $exp = $target + 1 | 0;
                var$15[$target] = 45;
            } else {
                jl_AbstractStringBuilder_insertSpace($this, $target, $target + 8 | 0);
                $exp = $target;
            }
            var$15 = $this.$buffer.data;
            $target = $exp + 1 | 0;
            var$15[$exp] = 73;
            $exp = $target + 1 | 0;
            var$15[$target] = 110;
            $target = $exp + 1 | 0;
            var$15[$exp] = 102;
            $exp = $target + 1 | 0;
            var$15[$target] = 105;
            $target = $exp + 1 | 0;
            var$15[$exp] = 110;
            $exp = $target + 1 | 0;
            var$15[$target] = 105;
            $target = $exp + 1 | 0;
            var$15[$exp] = 116;
            var$15[$target] = 121;
            return $this;
        }
        jl_AbstractStringBuilder_insertSpace($this, $target, $target + 3 | 0);
        var$15 = $this.$buffer.data;
        $exp = $target + 1 | 0;
        var$15[$target] = 78;
        $target = $exp + 1 | 0;
        var$15[$exp] = 97;
        var$15[$target] = 78;
        return $this;
    }
    if (1.0 / $value !== Infinity) {
        jl_AbstractStringBuilder_insertSpace($this, $target, $target + 4 | 0);
        var$15 = $this.$buffer.data;
        $exp = $target + 1 | 0;
        var$15[$target] = 45;
        $target = $exp + 1 | 0;
        var$15[$exp] = 48;
        $exp = $target + 1 | 0;
        var$15[$target] = 46;
        var$15[$exp] = 48;
        return $this;
    }
    jl_AbstractStringBuilder_insertSpace($this, $target, $target + 3 | 0);
    var$15 = $this.$buffer.data;
    $exp = $target + 1 | 0;
    var$15[$target] = 48;
    $target = $exp + 1 | 0;
    var$15[$exp] = 46;
    var$15[$target] = 48;
    return $this;
},
jl_AbstractStringBuilder_trailingDecimalZeros = $n => {
    let $result, $zeros, var$4;
    if ($n % 1000000000 | 0) {
        $result = 0;
        $zeros = 1;
        if (!($n % 100000000 | 0)) {
            $result = 8;
            $zeros = 100000000;
        }
        var$4 = $zeros * 10000 | 0;
        if (!($n % var$4 | 0))
            $result = $result | 4;
        else
            var$4 = $zeros;
        $zeros = var$4 * 100 | 0;
        if (!($n % $zeros | 0))
            $result = $result | 2;
        else
            $zeros = var$4;
        if (!($n % ($zeros * 10 | 0) | 0))
            $result = $result | 1;
        return $result;
    }
    return 9;
},
jl_AbstractStringBuilder_append0 = ($this, $c) => {
    return $this.$insert2($this.$length0, $c);
},
jl_AbstractStringBuilder_insert1 = ($this, $index, $c) => {
    jl_AbstractStringBuilder_insertSpace($this, $index, $index + 1 | 0);
    $this.$buffer.data[$index] = $c;
    return $this;
},
jl_AbstractStringBuilder_insert0 = ($this, $index, $obj) => {
    return $this.$insert0($index, $obj !== null ? $obj.$toString() : $rt_s(1));
},
jl_AbstractStringBuilder_ensureCapacity = ($this, $capacity) => {
    let var$2, $newLength, var$4, var$5, var$6;
    var$2 = $this.$buffer.data.length;
    if (var$2 < $capacity) {
        $newLength = var$2 < 1073741823 ? jl_Math_max($capacity, jl_Math_max(var$2 * 2 | 0, 5)) : 2147483647;
        var$4 = $this.$buffer.data;
        var$5 = $rt_createCharArray($newLength);
        var$6 = var$5.data;
        $capacity = jl_Math_min($newLength, var$4.length);
        var$2 = 0;
        while (var$2 < $capacity) {
            var$6[var$2] = var$4[var$2];
            var$2 = var$2 + 1 | 0;
        }
        $this.$buffer = var$5;
        return;
    }
},
jl_AbstractStringBuilder_toString = $this => {
    return jl_String__init_1($this.$buffer, 0, $this.$length0);
},
jl_AbstractStringBuilder_insertSpace = ($this, $start, $end) => {
    let var$3, $sz, $i, var$6;
    var$3 = $this.$length0;
    $sz = var$3 - $start | 0;
    $this.$ensureCapacity((var$3 + $end | 0) - $start | 0);
    $i = $sz - 1 | 0;
    while ($i >= 0) {
        var$6 = $this.$buffer.data;
        var$6[$end + $i | 0] = var$6[$start + $i | 0];
        $i = $i + (-1) | 0;
    }
    $this.$length0 = $this.$length0 + ($end - $start | 0) | 0;
},
jl_Appendable = $rt_classWithoutFields(0),
jl_StringBuilder = $rt_classWithoutFields(jl_AbstractStringBuilder),
jl_StringBuilder__init_0 = $this => {
    jl_AbstractStringBuilder__init_($this);
},
jl_StringBuilder__init_ = () => {
    let var_0 = new jl_StringBuilder();
    jl_StringBuilder__init_0(var_0);
    return var_0;
},
jl_StringBuilder_append = ($this, $string) => {
    jl_AbstractStringBuilder_append($this, $string);
    return $this;
},
jl_StringBuilder_append0 = ($this, $value) => {
    jl_AbstractStringBuilder_append2($this, $value, 10);
    return $this;
},
jl_StringBuilder_append1 = ($this, $value) => {
    let var$2;
    var$2 = $this.$length0;
    jl_AbstractStringBuilder_insert3($this, var$2, $value);
    return $this;
},
jl_StringBuilder_append2 = ($this, $b) => {
    let var$2, var$3, var$4;
    var$2 = $this.$length0;
    var$3 = $this;
    var$4 = $b ? $rt_s(12) : $rt_s(13);
    jl_AbstractStringBuilder_insert(var$3, var$2, var$4);
    return $this;
},
jl_StringBuilder_subSequence = ($this, var$1, var$2) => {
    let var$3;
    var$3 = $this;
    if (var$1 <= var$2 && var$1 >= 0 && var$2 <= var$3.$length0)
        return jl_String__init_1(var$3.$buffer, var$1, var$2 - var$1 | 0);
    var$3 = new jl_IndexOutOfBoundsException;
    jl_RuntimeException__init_(var$3);
    $rt_throw(var$3);
},
jl_StringBuilder_length = $this => {
    return $this.$length0;
},
jl_StringBuilder_toString = $this => {
    return jl_AbstractStringBuilder_toString($this);
},
jl_StringBuilder_ensureCapacity = ($this, var$1) => {
    jl_AbstractStringBuilder_ensureCapacity($this, var$1);
},
jl_StringBuilder_insert0 = ($this, var$1, var$2) => {
    jl_AbstractStringBuilder_insert0($this, var$1, var$2);
    return $this;
},
jl_StringBuilder_insert = ($this, var$1, var$2) => {
    jl_AbstractStringBuilder_insert1($this, var$1, var$2);
    return $this;
},
jl_StringBuilder_insert1 = ($this, var$1, var$2) => {
    jl_AbstractStringBuilder_insert($this, var$1, var$2);
    return $this;
};
function jl_Throwable() {
    let a = this; jl_Object.call(a);
    a.$message = null;
    a.$cause = null;
    a.$suppressionEnabled = 0;
    a.$writableStackTrace = 0;
    a.$suppressed = null;
    a.$stackTrace = null;
}
let jl_Throwable__init_ = ($this, $message) => {
    $this.$suppressed = $rt_createArray(jl_Throwable, 0);
    jl_Throwable_initNativeException($this);
    $this.$suppressionEnabled = 1;
    $this.$writableStackTrace = 1;
    $this.$message = $message;
},
jl_Throwable__init_0 = var_0 => {
    let var_1 = new jl_Throwable();
    jl_Throwable__init_(var_1, var_0);
    return var_1;
},
jl_Throwable_fillInStackTrace = $this => {
    return $this;
},
jl_Throwable_initNativeException = $this => {
    $rt_fillNativeException($this);
},
jl_Throwable_getMessage = $this => {
    return $this.$message;
},
jl_Throwable_getLocalizedMessage = $this => {
    return $this.$message;
},
jl_Throwable_getCause = $this => {
    let var$1;
    var$1 = $this.$cause;
    if (var$1 === $this)
        var$1 = null;
    return var$1;
},
jl_Throwable_printStackTrace = $this => {
    jl_Throwable_printStackTrace0($this, jl_System_err());
},
jl_Throwable_printStackTrace0 = ($this, $stream) => {
    let var$2, var$3, $element, var$5, var$6, var$7, var$8;
    var$2 = jl_Class_getName(jl_Object_getClass($this));
    var$3 = $stream;
    otcic_JSStderrPrintStream_print(var$3, var$2);
    $element = $this.$message;
    if ($element !== null) {
        var$2 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$2);
        jl_AbstractStringBuilder_append1(var$2, $rt_s(6));
        jl_AbstractStringBuilder_append1(var$2, $element);
        otcic_JSStderrPrintStream_print(var$3, jl_AbstractStringBuilder_toString(var$2));
    }
    a: {
        var$2 = $stream;
        otcic_JsConsolePrintStream_println0(var$2);
        var$5 = $this.$stackTrace;
        if (var$5 !== null) {
            var$5 = var$5.data;
            var$6 = var$5.length;
            var$7 = 0;
            while (true) {
                if (var$7 >= var$6)
                    break a;
                $element = var$5[var$7];
                otcic_JSStderrPrintStream_print(var$3, $rt_s(14));
                var$8 = $rt_s(1);
                if ($element !== null)
                    var$8 = $element.$toString();
                otcic_JsConsolePrintStream_println(var$2, var$8);
                var$7 = var$7 + 1 | 0;
            }
        }
    }
    var$2 = $this.$cause;
    if (var$2 !== null && var$2 !== $this) {
        otcic_JSStderrPrintStream_print(var$3, $rt_s(15));
        $this.$cause.$printStackTrace($stream);
    }
},
jl_Exception = $rt_classWithoutFields(jl_Throwable),
jl_RuntimeException = $rt_classWithoutFields(jl_Exception),
jl_RuntimeException__init_ = $this => {
    $this.$suppressed = $rt_createArray(jl_Throwable, 0);
    jl_Throwable_initNativeException($this);
    $this.$suppressionEnabled = 1;
    $this.$writableStackTrace = 1;
},
jl_RuntimeException__init_2 = () => {
    let var_0 = new jl_RuntimeException();
    jl_RuntimeException__init_(var_0);
    return var_0;
},
jl_RuntimeException__init_0 = ($this, $message) => {
    jl_Throwable__init_($this, $message);
},
jl_RuntimeException__init_1 = var_0 => {
    let var_1 = new jl_RuntimeException();
    jl_RuntimeException__init_0(var_1, var_0);
    return var_1;
},
otrr_ReflectionInfo = $rt_classWithoutFields(),
otrr_ClassInfo = $rt_classWithoutFields(otrr_ReflectionInfo),
otrr_ClassInfo_newArrayInstance = (var$0, var$1) => {
    switch (var$0.primitiveKind) {
        case 4: return $rt_createCharArray(var$1);
        case 5: return $rt_createIntArray(var$1);
        default: return $rt_createArray(var$0, var$1);
    }
},
otr_StringInfo = $rt_classWithoutFields(otrr_ReflectionInfo),
csm_NdSolve = $rt_classWithoutFields(),
csm_NdSolve_patternLiteralCache$0 = null,
csm_NdSolve_patternLiteralCache$1 = null,
csm_NdSolve_patternLiteralCache$2 = null,
csm_NdSolve_$callClinit = () => {
    csm_NdSolve_$callClinit = $rt_eraseClinit(csm_NdSolve);
    csm_NdSolve__clinit_();
},
csm_NdSolve_Assert = var$1 => {
    let var$2;
    csm_NdSolve_$callClinit();
    if (!var$1) {
        var$2 = new jl_Error;
        jl_Throwable__init_(var$2, $rt_s(16));
        $rt_throw(var$2);
    }
},
csm_NdSolve_isSane = $puzzleString => {
    let $n_d_puz, $n, $d, $puz, $$je;
    csm_NdSolve_$callClinit();
    try {
        $n_d_puz = (csm_NdSolve$PuzzleIO_puzzleFromString($puzzleString, 0)).data;
        $n = jl_Integer_intValue($n_d_puz[0]);
        $d = jl_Integer_intValue($n_d_puz[1]);
        $puz = $n_d_puz[2];
        if ($n <= 3)
            csm_NdSolve$SolveStuff_access$400($n, $d, $puz);
    } catch ($$e) {
        $$je = $rt_wrapException($$e);
        if ($$je instanceof jl_Throwable) {
            return 0;
        } else {
            throw $$e;
        }
    }
    return 1;
},
csm_NdSolve_solve = ($puzzleString, $whichToPosition, $whichToOrient, $progressWriter, $debugLevel) => {
    let $t, $n_d_puz, $d, $IThinkItsSolvable, $puz, $n, $solvedIt, var$13, var$14, $$je;
    csm_NdSolve_$callClinit();
    if (csm_NdSolve_isSane($puzzleString)) {
        if (csm_NdSolve_n($puzzleString) <= 3) {
            $t = null;
            if (csm_NdSolve_isSane($puzzleString)) {
                $n_d_puz = (csm_NdSolve$PuzzleIO_puzzleFromString($puzzleString, 0)).data;
                $d = $n_d_puz[0].$value0;
                $IThinkItsSolvable = $n_d_puz[1].$value0;
                $puz = $n_d_puz[2];
                if ($d <= 3) {
                    $IThinkItsSolvable = csm_NdSolve$SolveStuff_isSolvable($d, $IThinkItsSolvable, $puz, $whichToPosition, $whichToOrient, $t, $debugLevel);
                    if (!$IThinkItsSolvable && $progressWriter !== null) {
                        $progressWriter.$println0($rt_s(17));
                        $progressWriter.$flush();
                    }
                    $t = null;
                    a: {
                        try {
                            $n_d_puz = (csm_NdSolve$PuzzleIO_puzzleFromString($puzzleString, $debugLevel)).data;
                            $n = jl_Integer_intValue($n_d_puz[0]);
                            $d = jl_Integer_intValue($n_d_puz[1]);
                            $puz = $n_d_puz[2];
                            $n_d_puz = csm_NdSolve$SolveStuff_solve($n, $d, $puz, $whichToPosition, $whichToOrient, $progressWriter, $debugLevel);
                            if (!($n % 2 | 0))
                                $n_d_puz = csm_NdSolve$PuzzleManipulation_makeSoDoesntMoveFirstCubie($n, $d, $n_d_puz, $debugLevel);
                            if (!$IThinkItsSolvable)
                                break a;
                            $t = csm_NdSolve$PuzzleIO_access$500($n_d_puz, $n, $d, $puz);
                        } catch ($$e) {
                            $$je = $rt_wrapException($$e);
                            if ($$je instanceof jl_Throwable) {
                                $t = $$je;
                                if (!($t instanceof jl_OutOfMemoryError))
                                    break a;
                                otcic_JSStderrPrintStream_print(jl_System_err(), $rt_s(18));
                                $rt_throw($t);
                            } else {
                                throw $$e;
                            }
                        }
                        return $t;
                    }
                    $solvedIt = $t === null ? 1 : 0;
                    if (!$IThinkItsSolvable && !$solvedIt) {
                        if ($progressWriter !== null) {
                            $progressWriter.$println0($rt_s(19));
                            $progressWriter.$flush();
                        }
                        $puzzleString = new jl_Error;
                        jl_Throwable__init_($puzzleString, $rt_s(20));
                        $rt_throw($puzzleString);
                    }
                    csm_NdSolve_Assert($IThinkItsSolvable != $solvedIt ? 1 : 0);
                    var$13 = csm_NdSolve_patternLiteralCache$1;
                    if (var$13 === null) {
                        $puz = jur_PatternFactory_bitSetCharClass(0, 0);
                        jur_PatternFactory_addCharClassRange($puz, 9, 14);
                        jur_PatternFactory_addCharClassRange($puz, 32, 33);
                        $puz = jur_PatternFactory_rangeSet($puz);
                        var$14 = jur_PatternFactory_finalSet();
                        var$13 = jur_PatternFactory_pattern($rt_s(21), 0, jur_PatternFactory_singleSet($puz, var$14), 0, (-1), (-1));
                        $puz.$next0 = var$14;
                        csm_NdSolve_patternLiteralCache$1 = var$13;
                    }
                    $puzzleString = jur_Matcher_replaceAll(jur_Pattern_matcher(var$13, $puzzleString), $rt_s(2));
                    $puz = csm_NdSolve_patternLiteralCache$2;
                    if ($puz === null) {
                        $puz = csm_NdSolve_patternLiteral$2();
                        csm_NdSolve_patternLiteralCache$2 = $puz;
                    }
                    $puzzleString = jur_Matcher_replaceAll(jur_Pattern_matcher($puz, $puzzleString), $rt_s(22));
                    if ($IThinkItsSolvable) {
                        otcic_JSStderrPrintStream_print(jl_System_err(), $rt_s(18));
                        jl_Throwable_printStackTrace($t);
                        otcic_JsConsolePrintStream_println0(jl_System_err());
                        otcic_JsConsolePrintStream_println0(jl_System_err());
                        otcic_JsConsolePrintStream_println(jl_System_err(), $rt_s(23));
                    } else {
                        otcic_JsConsolePrintStream_println0(jl_System_err());
                        otcic_JsConsolePrintStream_println0(jl_System_err());
                        otcic_JsConsolePrintStream_println(jl_System_err(), $rt_s(24));
                        otcic_JsConsolePrintStream_println(jl_System_err(), $rt_s(25));
                    }
                    otcic_JsConsolePrintStream_println(jl_System_err(), $rt_s(26));
                    otcic_JsConsolePrintStream_println(jl_System_err(), $rt_s(27));
                    otcic_JsConsolePrintStream_println(jl_System_err(), $rt_s(28));
                    otcic_JsConsolePrintStream_println0(jl_System_err());
                    otcic_JsConsolePrintStream_println(jl_System_err(), $puzzleString);
                    otcic_JsConsolePrintStream_println(jl_System_err(), $rt_s(29));
                    otcic_JsConsolePrintStream_println0(jl_System_err());
                    $puzzleString = new jl_Error;
                    jl_Throwable__init_($puzzleString, $rt_s(30));
                    $rt_throw($puzzleString);
                }
                $progressWriter = new jl_Error;
                $t = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_($t);
                jl_AbstractStringBuilder_append($t, $rt_s(31));
                $t = jl_StringBuilder_append0($t, csm_NdSolve_n($puzzleString));
                jl_AbstractStringBuilder_append($t, $rt_s(32));
                $puzzleString = jl_StringBuilder_append0($t, csm_NdSolve_d($puzzleString));
                jl_AbstractStringBuilder_append($puzzleString, $rt_s(33));
                jl_Throwable__init_($progressWriter, jl_AbstractStringBuilder_toString($puzzleString));
                $rt_throw($progressWriter);
            }
            $puzzleString = new jl_Error;
            jl_Throwable__init_($puzzleString, $rt_s(34));
            $rt_throw($puzzleString);
        }
        $progressWriter = new jl_Error;
        $t = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($t);
        jl_AbstractStringBuilder_append($t, $rt_s(35));
        $t = jl_StringBuilder_append0($t, csm_NdSolve_n($puzzleString));
        jl_AbstractStringBuilder_append($t, $rt_s(32));
        $puzzleString = jl_StringBuilder_append0($t, csm_NdSolve_d($puzzleString));
        jl_AbstractStringBuilder_append($puzzleString, $rt_s(36));
        jl_Throwable__init_($progressWriter, jl_AbstractStringBuilder_toString($puzzleString));
        $rt_throw($progressWriter);
    }
    $puzzleString = new jl_Error;
    jl_Throwable__init_($puzzleString, $rt_s(37));
    $rt_throw($puzzleString);
},
csm_NdSolve_n = $puzzleString => {
    csm_NdSolve_$callClinit();
    return (csm_NdSolve$PuzzleIO_puzzleFromString($puzzleString, 0)).data[0].$value0;
},
csm_NdSolve_d = $puzzleString => {
    csm_NdSolve_$callClinit();
    return (csm_NdSolve$PuzzleIO_puzzleFromString($puzzleString, 0)).data[1].$value0;
},
csm_NdSolve_access$000 = $x0 => {
    csm_NdSolve_$callClinit();
    csm_NdSolve_Assert($x0);
},
csm_NdSolve_patternLiteral$2 = () => {
    let var$1, var$2, var$3, var$4, var$5, var$6;
    csm_NdSolve_$callClinit();
    var$1 = jur_AbstractLineTerminator_unicodeLT;
    if (var$1 === null) {
        var$1 = new jur_AbstractLineTerminator$2;
        jur_AbstractLineTerminator_unicodeLT = var$1;
    }
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$3 = jur_PatternFactory_finalSet();
    var$4 = jur_PatternFactory_pattern($rt_s(38), 0, jur_PatternFactory_singleSet(var$2, var$3), 0, (-1), (-1));
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$6 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$6;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$6.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$5 = jur_PatternFactory_dotSet(var$1);
    var$2.$next0 = var$5;
    var$2 = jur_PatternFactory_dotSet(var$1);
    var$5.$next0 = var$2;
    var$2.$next0 = var$3;
    return var$4;
},
csm_NdSolve_solveMoves$exported$0 = var$1 => {
    let var$2, var$3, var$4, var$5, var$6, var$7, var$8, var$9, var$10, var$11, var$12, var$13, var$14, var$15;
    csm_NdSolve_$callClinit();
    var$1 = $rt_str(var$1);
    var$2 = jl_String_trim(csm_NdSolve_solve(var$1, (-1), (-1), null, 0));
    if (!jl_String_isEmpty(var$2)) {
        var$3 = csm_NdSolve$PuzzleIO_puzzleFromString(var$1, 0);
        var$1 = csm_NdSolve_patternLiteralCache$0;
        if (var$1 === null) {
            var$4 = null;
            var$5 = new jur_StateMachineSet;
            var$6 = jl_String_toCharArray($rt_s(39));
            var$7 = var$6.data;
            var$8 = jl_String_toCharArray($rt_s(40));
            var$9 = var$8.data;
            jur_AbstractSet__init_(var$5);
            var$5.$bounds = var$6;
            var$5.$transitions = var$8;
            var$10 = var$7.length + 1 | 0;
            var$5.$segmentCount = var$10;
            var$5.$startState = 1;
            var$5.$firstAccepting = 2;
            var$5.$mode0 = 0;
            var$5.$fallback = var$4;
            var$11 = var$9.length / var$10 | 0;
            var$5.$asciiTransitions = $rt_createCharArray(var$11 << 7);
            var$12 = 0;
            while (var$12 < 128) {
                var$10 = jur_StateMachineSet_findSegment(var$5, var$12 & 65535);
                var$13 = 0;
                while (var$13 < var$11) {
                    var$5.$asciiTransitions.data[(var$13 << 7) + var$12 | 0] = var$9[$rt_imul(var$13, var$5.$segmentCount) + var$10 | 0];
                    var$13 = var$13 + 1 | 0;
                }
                var$12 = var$12 + 1 | 0;
            }
            var$14 = jur_PatternFactory_finalSet();
            var$1 = jur_PatternFactory_pattern($rt_s(41), 0, jur_PatternFactory_singleSet(var$5, var$14), 0, (-1), (-1));
            var$5.$next0 = var$14;
            csm_NdSolve_patternLiteralCache$0 = var$1;
        }
        var$14 = ju_ArrayList__init_();
        var$1 = jur_Pattern_matcher(var$1, var$2);
        var$15 = 0;
        var$12 = 0;
        var$2 = var$2;
        if (var$2.$nativeString.length) {
            while (jur_Matcher_find0(var$1)) {
                var$15 = var$15 + 1 | 0;
                ju_ArrayList_add(var$14, jl_String_substring(var$2, var$12, jur_Matcher_start(var$1)));
                var$12 = jur_Matcher_end(var$1);
            }
            ju_ArrayList_add(var$14, jl_String_substring(var$2, var$12, var$2.$nativeString.length));
            var$11 = var$15 + 1 | 0;
            while (true) {
                var$11 = var$11 + (-1) | 0;
                if (var$11 < 0)
                    break;
                if ((ju_ArrayList_get(var$14, var$11)).$nativeString.length)
                    break;
                ju_ArrayList_checkIndex(var$14, var$11);
                var$12 = var$14.$size0 - 1 | 0;
                var$14.$size0 = var$12;
                var$10 = var$11;
                while (var$10 < var$12) {
                    var$9 = var$14.$array.data;
                    var$15 = var$10 + 1 | 0;
                    var$9[var$10] = var$9[var$15];
                    var$10 = var$15;
                }
                var$14.$array.data[var$12] = null;
                var$14.$modCount = var$14.$modCount + 1 | 0;
            }
            if (var$11 < 0)
                var$11 = 0;
            var$9 = $rt_createArray(jl_String, var$11);
            var$9 = ju_AbstractCollection_toArray(var$14, var$9);
        } else {
            var$9 = $rt_createArray(jl_String, 1);
            var$9.data[0] = $rt_s(2);
        }
        var$3 = var$3.data;
        var$3 = (csm_NdSolve$PuzzleIO_movesFromStrings(var$9, var$3[0].$value0, var$3[1].$value0, var$3[2])).data;
        var$1 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$1);
        var$11 = var$3.length;
        var$15 = 0;
        while (var$15 < var$11) {
            var$9 = var$3[var$15].data;
            var$12 = var$9.length;
            var$10 = 0;
            while (var$10 < var$12) {
                var$13 = var$9[var$10];
                if (var$1.$length0 > 0)
                    jl_AbstractStringBuilder_append0(var$1, 44);
                jl_StringBuilder_append0(var$1, var$13);
                var$10 = var$10 + 1 | 0;
            }
            var$15 = var$15 + 1 | 0;
        }
        var$1 = jl_AbstractStringBuilder_toString(var$1);
    } else
        var$1 = $rt_s(2);
    return $rt_ustr(var$1);
},
csm_NdSolve_solvedState$exported$1 = (var$1, var$2) => {
    let var$3, var$4, var$5, var$6, var$7, var$8;
    csm_NdSolve_$callClinit();
    var$3 = var$1;
    var$4 = var$2;
    if (var$3 >= 1 && var$4 >= 1) {
        var$5 = var$3 + 2 | 0;
        if (!(jl_Math_pow(var$5, var$4) > 1.0E9)) {
            var$2 = csm_Arrays_repeat0(null, var$5, var$4);
            var$6 = csm_Arrays_intpow(var$5, var$4);
            var$7 = 0;
            while (var$7 < var$6) {
                var$8 = csm_Arrays_unFlatIndex(var$7, var$5, var$4);
                csm_Arrays_set(var$2, var$8, var$8);
                var$7 = var$7 + 1 | 0;
            }
            var$1 = new jl_StringBuffer;
            jl_AbstractStringBuilder__init_(var$1);
            csm_NdSolve$PuzzleIO__puzzleToString(var$3, var$4, var$4, var$2, csm_Arrays_repeat(0, var$4), var$1);
            return $rt_ustr(jl_AbstractStringBuilder_toString(var$1));
        }
    }
    var$2 = new jl_Error;
    var$1 = new jl_StringBuilder;
    jl_AbstractStringBuilder__init_(var$1);
    jl_AbstractStringBuilder_append(var$1, $rt_s(42));
    var$1 = jl_StringBuilder_append0(var$1, var$3);
    jl_AbstractStringBuilder_append(var$1, $rt_s(43));
    var$1 = jl_StringBuilder_append0(var$1, var$4);
    jl_AbstractStringBuilder_append(var$1, $rt_s(44));
    jl_Throwable__init_(var$2, jl_AbstractStringBuilder_toString(var$1));
    $rt_throw(var$2);
},
csm_NdSolve__clinit_ = () => {
    jl_String__clinit_();
    jl_Integer__clinit_();
    jl_Character__clinit_();
    jur_AbstractSet__clinit_();
    ju_Collections__clinit_();
    jur_AbstractCharClass$PredefinedCharacterClasses__clinit_();
    jur_AbstractCharClass__clinit_();
    jl_Boolean__clinit_();
    jl_Double__clinit_();
    jl_AbstractStringBuilder$Constants__clinit_();
    jl_Long__clinit_();
    otcit_DoubleAnalyzer__clinit_();
},
jl_ClassCastException = $rt_classWithoutFields(jl_RuntimeException),
otp_Platform = $rt_classWithoutFields(),
otji_JS = $rt_classWithoutFields(),
otci_IntegerUtil = $rt_classWithoutFields(),
ju_Comparator = $rt_classWithoutFields(0),
jl_String$_clinit_$lambda$_123_0 = $rt_classWithoutFields();
function jl_Character() {
    jl_Object.call(this);
    this.$value = 0;
}
let jl_Character_TYPE = null,
jl_Character_classMapping = null,
jl_Character_characterCache = null,
jl_Character_$$metadata$$4 = null,
jl_Character__init_0 = ($this, $value) => {
    $this.$value = $value;
},
jl_Character__init_ = var_0 => {
    let var_1 = new jl_Character();
    jl_Character__init_0(var_1, var_0);
    return var_1;
},
jl_Character_charValue = $this => {
    return $this.$value;
},
jl_Character_valueOf = $value => {
    let var$2, $result;
    var$2 = jl_Character_characterCache.data;
    if ($value < var$2.length) {
        $result = var$2[$value];
        if ($result === null) {
            $result = jl_Character__init_($value);
            jl_Character_characterCache.data[$value] = $result;
        }
        return $result;
    }
    return jl_Character__init_($value);
},
jl_Character_toString = $this => {
    let var$1, var$2, var$3;
    var$1 = $this.$value;
    var$2 = new jl_String;
    var$3 = $rt_createCharArray(1);
    var$3.data[0] = var$1;
    jl_String__init_(var$2, var$3);
    return var$2;
},
jl_Character_equals = ($this, $other) => {
    if ($this !== $other)
        return $other instanceof jl_Character && $other.$value == $this.$value ? 1 : 0;
    return 1;
},
jl_Character_hashCode = $this => {
    return $this.$value;
},
jl_Character_isHighSurrogate = $ch => {
    return ($ch & 64512) == 55296 ? 1 : 0;
},
jl_Character_isLowSurrogate = $ch => {
    return ($ch & 64512) == 56320 ? 1 : 0;
},
jl_Character_forDigit = ($digit, $radix) => {
    if ($radix >= 2 && $radix <= 36 && $digit >= 0 && $digit < $radix)
        return $digit >= 10 ? ((97 + $digit | 0) - 10 | 0) & 65535 : (48 + $digit | 0) & 65535;
    return 0;
},
jl_Character__clinit_ = () => {
    jl_Character_TYPE = $rt_cls($rt_charcls);
    jl_Character_characterCache = $rt_createArray(jl_Character, 128);
},
jl_Character_obtainClasses$$create = () => {
    return {"value" : "PA-Y$;Y$679:95Y#J+Y#Z$Y#B;697<8<C;6:7:PB-9[%=9<=&>:1=<=:L#<#Y#<,&?L$9B8:B(C9:C)!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!C#!#!#!#!#!#!#!#!C#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#B##!#!C$B##!#B##B$C#B%#B##B$C$B##B##!#!#B##!C#!#B##B$#!#B#C#&!C$F%!$#!$#!$#!#!#!#!#!#!#!#!C#!#!#!#!#!#!#!#!#!C#!$#!#B$#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!C(B##B#C#!#B%#!#!#!#!CgF#C;E3]%E-]/E&](%<%]2b\'Q! !#!#%<!#A#%C$9!A%]#!9B$ ! B##B2 B*CD!C#B$C$!#!#!#!#!#!#!#!#!#!#!#!C&!#:!#B#C#BTCQ!#!#!#!"
    + "#!#!#!#!#!#!#!#!#!#!#!#!#!#=G&H#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#B##!#!#!#!#!#!C#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!# BG E#Y\'CJ95E#^#; GN5\'9G#9G#9G$A\'F<A%F%Y#A,Q\'Z$Y#;Y#^#G,91Y$FA%F+G6J+Y%F#\'b&D! 9&G(1=G\'E#G#=G%F#J+F$^#&Y/ 1&\'F?G<A#b&:! G,&A/J+FBG*E#=Y$%A#\'[#F7G%%G*%G$%G&A#Y0 F:G$A#9 F,A&F9<F(Q#A&G*FJ%G91GA)FW\')\'&I$G)I%\'I#&G(F+G#Y#J+9%F0\'I#\'F)A#F#A#F7 F( &A$F%A#\'&I$G%A#I#A#I#\'&A))A%F# F$G#A#J+F#[#L\'=;&9\'& G#) F\'A%F#A#F7 F( F# F"
    + "# F#A#\' I$G#A%G#A#G$A$\'A(F% &A(J+G#F$\'9A+G#) F* F$ F7 F( F# F&A#\'&I$G& G#) I#\'A#&A0F#G#A#J+9;A(&G\' \'I# F)A#F#A#F7 F( F# F&A#\'&)\')G%A#I#A#I#\'A&G%)A%F# F$G#A#J+=&L\'A+\'& F\'A$F$ F%A$F# & F#A$F#A$F$A$F-A%I#\'I#A$I$ I$\'A#&A\')A/J+L$^\';=A&\'I$\'F) F$ F8 F1A#\'&G$I% G$ G%A(G# F$ F#A#F#G#A#J+A(9L(=&\'I#9F) F$ F8 F+ F&A#\'&)\'I& \'I# I#G#A(I#A&F$ F#G#A#J+ F#)A-G#I#F* F$ FJG#&I$G% I$ I$\'&=A%F$)L(F$G#A#J+L*=F\' \'I# F3A$F9 F* &A#F(A$\'A%I$G$ \' I)A\'J+A#I#9A-FQ\'F#G(A%;F\'%G)9J+Y#AFF# & F& F9 & F+\'F#G*&A#F& % G( J+A#F%AA&^$Y0=9^$G#^\'J"
    + "+L+=\'=\'=\'6767I#F) FEA%G/)G&9G#F&G, GE ^)\'^\' ^#Y&^%Y#AFFLI#G%)G\')G#I#G#&J+Y\'F\'I#G#F%G$&I$F#I(F$G%F.\'I#G#I\'\'&)J+I$\'^#BG !A&!A#CL9%C$b&*&  F%A#F( & F%A#FJ F%A#FB F%A#F( & F%A#F0 FZ F%A#FeA#G$Y*L5A$F1^+A\'b!7! A#C\'A#5b&M* =9F2-F;67A$FmY$K$F)A(F3G$)A*F4G#)Y#A*F3G#A-F. F$ G#A-FUG#)G(I)\'I#G,Y$%Y$;&\'A#J+A\'L+A\'Y\'5Y%G$1\'J+A\'FD%FWA\'F&G#FC\'&A&FhA+F@ G$I%G#I$A%I#\'I\'G$A%=A$Y#J+F?A#F&A,FMA%F;A\'J+,A$^CF8G#I#\'A#Y#FV)\')G( \')\'I#G)I\'G+A#\'J+A\'J+A\'Y(%Y\'A#G/(GSA0G%)FP\')G&)\'I&\'I#F) Y#J+Y(^+G*^*Y$G#)F?)G%I#G#)G$F#J+FM\')G#I$\')G$I#A)Y"
    + "%FEI)G)I#G#A$Y&J+A$F$J+F?E\'Y#C*!#A&BLA#B$Y)A)G$9G.)G(F%\'F\'\'F#)G#&A&CMEaC.%CCEFGb!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!C*!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!C*B)C\'A#B\'A#C)B)C)B)C\'A#B\'A#C) ! ! ! !C)B)C/A#C)D)C)D)C)D)C& C#B%$<#]$C$ C#B%$]$C%A#C#B% ]$C)B&]$A#C$ C#B%$]# M,Q&U\'Y#>?6_#?6>Y)./Q&-Y*>?Y%X#Y$:67Y,:98Y+-Q& Q+,%A#L\'Z$67%L+Z$67E2[FA,G."
    + "H%\'H$G-A0^#!^%!^##B$C#B$#=!^#:B&^\'!=!=!=B%=#B%#F%#^#C#B#Z&!C%=:^##=L1KD!#K%,^#A%Z&^&Z#^%:^#:^#:^(:^@Z#^#:=:^@b:-% ^)6767^5Z#^(67b=2! :^?Z:^IZ\'^jA7^,A6L^^pL7b=X# :^*:^WZ)b=P! :b=Y$ 67676767676767L?^MZ&67Z@6767676767Z1b= % b:$# 6767676767676767676767Za6767ZA67b:#% ^QZ6^#Z\'^HA#b=+# BQCQ!#B$C#!#!#!#B%#!C#!C\'E#B$#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!C#^\'!#!#G$!#A&Y%,Y#CG #A&#A#FYA(%9A/\'F8A*F( F( F( F( F( F( F( F( GAY#>?>?Y$>?9>?Y*5Y#59>?Y#>?67676767Y&%Y"
    + "+U#Y%596Y.^#Y$676767675A#Y#67A=^; b=:! A-b=7$ A;^1-Y$=%&+6767676767^#6767676756W#=K*G%I#5E&^#K$%&9^# b&7! A#G#]#E#&5b&;! 9E$&A&FL b&?!  ^#L%^+FA^GA*=F1^@ L+^?L)=L0^AL+^HL0b= & b& H!^bb&  %b&6)!%b&X2 A$^XA*FIE\'Y#b&-% %Y$F1J+F#A5!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#&\'H$9G+9%!#!#!#!#!#!#!#!#!#!#!#!#!#!#E#G#FhK+G#Y\'A)]8E*]#!#!#!#!#!#!#!C$!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#!#%C)!#!#B##!#!#!#!#%]#!#!#&!#!C$!#!#!#!#!#!#!#!#!#!#B&#B&#!#!#!#!#!#!#!#B%#!#B##!#!#!#!#!#!#!#B#A%!A/E%!#&"
    + "E##F(\'F$\'F%\'F8I#G#)^%\'A$L\'^#;=A\'FUY%A)I#FSI1G#A)Y#J+A\'G3F\'Y$&9F#\'J+F=G)Y#F8G,I#A,9F>A$G$)FP\'I#G%I#G#I$Y. %J+A%Y#F&\'%F*J+F& FJG\'I#G#I#G#A*F$\'F)\')A#J+A#Y%F1%F\'^$&)\')FS\'&G$F#G#F&G#&\'&A9F#%Y#F,)G#I#Y#&E#)\'A+F\'A#F\'A#F\'A*F( F( CL<E%C*%]#B#A#b#1! FDI#\'I#\'I#9)\'A#J+A\'b&EO#A-F8A%FRA%b4 A b3 E!b&O& A#b&K! AGC(A-C&A&&\'F+:F. F& & F# F# b&M! ]2^1b&L& 76^1Fb^#FW^)AAF-;^$G1Y(679A\'G19U#X#6767676767676767Y#67Y%X$Y$ Y%5676767Y$:5Z$ 9;Y#A%F& b&(# A#1 Y$;Y$679:95Y#J+Y#Z$Y#B;697<8<C;6:7:67967Y#F+%FNE#F@A$F\'A#F\'A#F\'A#F$A$[#:<=[# "
    + "=Z%^#A+Q$^#A#F- F; F4 F# F0A#F/ACb&]! A&Y$A%LNA$^*KVL%^2L#^$ ^.A$=AP^N\'b ## F>A$FRA0\'L<A%FAL%A*F5+F)+A&FGG&A&F? 9FEA%F)9K&AKBICIFpA#J+A\'BEA%CEA%FIA)FUA,9B, B0 B( B# C, C0 C( C#A$FUA-b&X% A*F7A+F)A9E\' EK E/AbF\'A#& FM F#A$&A#F8 9L)F8^#L(F@A)L*AQF4 F#A&L&F7L\'A$9F;A&9F;AGFYA%L#F#L1A#LO&G$ G#A&G%F% F$ F>A#G$A%\'L*A(Y*A(F>L#9F>L$AAF)=F=G#A%L&Y(A*FWA$Y(F7A#L)F4A&L)F3A(Y%A-L(b 1! FkAXBTA.CTA(L\'FEG%A)J+A\'J+F%%&B7A$G&5%C7A)Z#b 1$ L@ FK G#5A#F#A1F$%F# ]#G&9^)F7 G1F>L+&A)F7G,L%Y&A7F3G%Y%AGF6L(A5F8A*)\')FVG0Y(A%L5J+\'F#G#&"
    + "A*G$)FNI$G%I#G#Y#1Y%\'A+1A#F:A(J+A\'G$FEG&)G) J+Y%&I#&A)FD\'Y#&A*G#)FQI$G*I#F%Y%G%9)\'J+&9&Y$ L5A,F3 F:I$G$I#\')G#Y\'\'F#\'A`F( & F% F0 F+9A\'FP\'I$G)A&J+A\'G#I# F)A#F#A#F7 F( F# F& G#&I#\'I%A#I#A#I$A#&A\')A&F&I#A#G(A$G&A,F+ &A#& FG &I$G\' )A#) I% I#\')\'&\'&Y# Y#A)G#A>FVI$G)I#G$)\'F%Y&J+Y# 9\'F$A?FQI$G\')\'I%G#)G#F#9&A)J+b G# FPI$G%A#I%G#)G#Y8F%G#ACFQI$G)I#\')G#Y$&A,J+A\'Y.A4FL\')\'I#G\')\'&9A\'J+A\'J5A=F<A#\')\'I#G%)G&A%J+L#Y$=F(b Z# FMI$G*)G#9b E! BACAJ+L*A-F)A#&A#F) F# F9I\' I#A#G#)\'&)&)\'Y$A*J+AhF)A#FHI$G%A#G#I%\'&9&)A<&G+FIG\')&G%Y)\'A)"
    + "&G\'I#G$FOG.)G#Y$&Y&A.FkA(Y+&b 6! \')G$)\')b 9! FB9A/J+A\'F* FF)G( G\')\'&Y&A+J+L4A$Y#F?A#G7 )G()G#)G#AkF( F# FGG\'A$\' G# G(&\'A)J+A\'F\' F# FAI& G# I#\')\'&A(J+A\'FJ%F#A%J+b W$ F4G#I#Y#A(G#&)F. FCI#G&A$I#\')\'Y.J+\'b 6! &A0L6^)[%^2A.9b&;/ b G! b+Q! Y&K,b&%$ A-b+X% b *E b&B! Y#A.b&Q1 Q1\'F\'G0A+b&<` A&b&(* b ZK!F?G-I$G$J+b \'< b&Z) A(F@ J+A%Y#Fq J+A\'F?A#G&9A+FQG(Y&^%E%9=A+J+ L( F6A&F4b Q\' E$FIE#Y$J+A\'F9\'F%\'A#J+b 7# BACAL8Y%A&B:A#C:AMFmA%\'&IXA(G%E.AbE#9%\'A,I#E#K$A*b&<T!AEFCb @! b&T! A.b&3/ A/FTb >Y!E% E( E# b&J% A*&A>F$A#&A/F&"
    + "A(b&-\' b %E b&L! A&F.A$F*A(F+A#=G#9Q%b =_ b=Q$ J+^$A$b=U\' A\'^8 ^$A)Z$^1Z/A#GOA#G8A*b=U! A^b=W$ A+^HG#^^I#G$^$I\'Q)G)^#G(^?G%b=5# G$=A+I$^)G#^#)^AI#A`L5A-L5A-b=8! A*L:b (# B;C;B;C( C3B;C;! B#A#!A#B#A#B% B)C% # C( C,B;C;B# B%A#B) B( C;B# B% B& !A$B( C;B;C;B;C;B;C;B;C;B;C;B;C> B::C::C\'B::C::C\'B::C::C\'B::C::C\'B::C::C\'!#A#JSb= ) GX^%GS^)\'^/\'^#Y&A0G& G0b 1! Z>b D0 C+&CV!C(!#!C#!C$!C7!#!#!#!C$!#!#!#!#!#!#!#F#A/C(AWETG( G2A#G( G# G&A&E`AB\'b Q! FNA$G(E(A#J+A%&=b  & F?\'A2FMG%J+A&;b 1( F<%G%J+b 7$ F?G#&J+A%9b  $ F@ F$\'"
    + "F#\'F(G#F&\'A)&%b A$ F( F% F# F0 b&&$ A#L*G(AJBCCCG(%A%J+A%Y#b 2- L]=L$;L%AnLN=L0b #$ F% F< F# &A#& F+ F% & &A\'&A%& & & F$ F# &A#& & & & & F# &A#F% F( F% F% & F+ F2A&F$ F& F2AUZ#b /% ^MA%b=E! A-^0A#^0 ^0 ^FA+L.b=C# AX^>A.^MA%^*A(^#A/^\'b ;# b=]$ ]&b=;, A#^2A$^.A$b==$ A%^-A%^=A%^YA)^+A\'^IA)^?A#^-A%^#A/Z*AHb=9& A)^/A#^.A$^i =A$^3 ^.A$^-A&b=4#  b==! J+=b &1 b&  %b&  %b&A<#AAb&@%! b&/;!A#b&RU!A0b&O* b CG b&?) b C8 b&,.!A&b&K%#b   %b   %b \'O!b& R#b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   "
    + "%b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b   %b !0 1A?b1A! b  # b\'Q$ b   %b   %b   %b 1Y$b3  %b3  %b3  %b3`a$A#b3  %b3  %b3  %b3`a$"};
},
ju_Objects = $rt_classWithoutFields(),
otji_JSWrapper = $rt_classWithoutFields(),
csm_NdSolve$PuzzleIO = $rt_classWithoutFields(),
csm_NdSolve$PuzzleIO_patternLiteralCache$0 = null,
csm_NdSolve$PuzzleIO__puzzleToString = ($n, $d, $D, $puz, $offset, $sb) => {
    let $item, $targetIndex, $extremeAxis, $nExtremes, $iDim, var$12, var$13;
    if (!$d) {
        $item = csm_Arrays_get($puz, $offset);
        if ($item !== null) {
            if (jl_Class_isArray(jl_Object_getClass($item))) {
                $targetIndex = $item;
                $extremeAxis = (-1);
                $nExtremes = 0;
                $iDim = 0;
                $d = $n + 1 | 0;
                while ($iDim < $D) {
                    $offset = $targetIndex.data;
                    if (!($offset[$iDim] && $offset[$iDim] != $d)) {
                        $nExtremes = $nExtremes + 1 | 0;
                        $extremeAxis = $iDim;
                    }
                    $iDim = $iDim + 1 | 0;
                }
                if ($nExtremes == 1)
                    jl_AbstractStringBuilder_append0($sb, ((!$targetIndex.data[$extremeAxis] ? 65 : 97) + $extremeAxis | 0) & 65535);
                else
                    jl_AbstractStringBuilder_append0($sb, 32);
            } else
                jl_AbstractStringBuilder_append1($sb, $item);
        } else
            jl_AbstractStringBuilder_append0($sb, 32);
    } else {
        $targetIndex = $offset.data;
        $iDim = $D - $d | 0;
        $targetIndex[$iDim] = 0;
        var$12 = $n + 2 | 0;
        var$13 = $d - 1 | 0;
        while ($targetIndex[$iDim] < var$12) {
            csm_NdSolve$PuzzleIO__puzzleToString($n, var$13, $D, $puz, $offset, $sb);
            $targetIndex[$iDim] = $targetIndex[$iDim] + 1 | 0;
        }
        if ($d == (($D + 1 | 0) / 2 | 0))
            jl_AbstractStringBuilder_append0($sb, 10);
    }
},
csm_NdSolve$PuzzleIO_puzzleFromString0 = ($n, $d, $s, $debugLevel) => {
    let $nNonSpacesExpected, $nonSpaces, $puz, var$8, $iNonSpace, $nIndices, $iIndex, $index;
    $nNonSpacesExpected = $rt_imul(2 * $d | 0, csm_Arrays_intpow($n, $d - 1 | 0));
    $debugLevel = $rt_compare($debugLevel, 2);
    if ($debugLevel >= 0) {
        $nonSpaces = jl_System_out();
        $puz = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($puz);
        jl_AbstractStringBuilder_append($puz, $rt_s(45));
        $puz = jl_AbstractStringBuilder_toString(jl_StringBuilder_append0($puz, $nNonSpacesExpected));
        otcic_JsConsolePrintStream_println($nonSpaces, $puz);
    }
    $nonSpaces = jur_Matcher_replaceAll(jur_Pattern_matcher(csm_NdSolve$PuzzleIO_cachedPatternLiteral$0(), $s), $rt_s(2));
    if ($nonSpaces.$nativeString.length == $nNonSpacesExpected) {
        if ($debugLevel >= 0) {
            $s = jl_System_out();
            $puz = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_($puz);
            jl_AbstractStringBuilder_append($puz, $rt_s(46));
            jl_AbstractStringBuilder_append($puz, csm_Arrays_toString($nonSpaces));
            $puz = jl_AbstractStringBuilder_toString($puz);
            otcic_JsConsolePrintStream_println($s, $puz);
        }
        $s = null;
        var$8 = $n + 2 | 0;
        $puz = csm_Arrays_repeat0($s, var$8, $d);
        $iNonSpace = 0;
        $nIndices = csm_Arrays_intpow(var$8, $d);
        $iIndex = 0;
        while ($iIndex < $nIndices) {
            $index = csm_Arrays_unFlatIndex($iIndex, var$8, $d);
            if (csm_NdSolve$PuzzleManipulation_access$300($n, $d, $index)) {
                $s = new jl_Character;
                $debugLevel = $iNonSpace + 1 | 0;
                jl_Character__init_0($s, jl_String_charAt($nonSpaces, $iNonSpace));
                csm_Arrays_set($puz, $index, $s);
                $iNonSpace = $debugLevel;
            } else
                csm_Arrays_set($puz, $index, jl_Character__init_(32));
            $iIndex = $iIndex + 1 | 0;
        }
        csm_NdSolve_access$000($iNonSpace == $nNonSpacesExpected ? 1 : 0);
        return $puz;
    }
    $s = new jl_Error;
    $puz = new jl_StringBuilder;
    jl_AbstractStringBuilder__init_($puz);
    jl_AbstractStringBuilder_append($puz, $rt_s(47));
    $puz = jl_StringBuilder_append0($puz, $nNonSpacesExpected);
    jl_AbstractStringBuilder_append($puz, $rt_s(48));
    jl_Throwable__init_($s, jl_AbstractStringBuilder_toString(jl_StringBuilder_append0($puz, $nonSpaces.$nativeString.length)));
    $rt_throw($s);
},
csm_NdSolve$PuzzleIO_puzzleFromString = ($s, $debugLevel) => {
    let var$3, var$4, $colorCounts, $i, $c, var$8, $nColors, $d, $N, var$12, $n, $faceSize, var$15;
    var$3 = $rt_compare($debugLevel, 2);
    if (var$3 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(49));
    var$4 = jur_Matcher_replaceAll(jur_Pattern_matcher(csm_NdSolve$PuzzleIO_cachedPatternLiteral$0(), $s), $rt_s(2));
    $colorCounts = ju_HashMap__init_();
    $i = 0;
    while ($i < var$4.$nativeString.length) {
        $c = jl_Character__init_(jl_String_charAt(var$4, $i));
        if (!ju_HashMap_containsKey($colorCounts, $c)) {
            var$8 = $rt_createIntArray(1);
            var$8.data[0] = 0;
            ju_HashMap_put($colorCounts, $c, var$8);
        }
        var$8 = (ju_HashMap_get($colorCounts, $c)).data;
        var$8[0] = var$8[0] + 1 | 0;
        $i = $i + 1 | 0;
    }
    $nColors = $colorCounts.$elementCount;
    if (var$3 >= 0) {
        $c = jl_System_out();
        $s = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($s);
        jl_AbstractStringBuilder_append($s, $rt_s(50));
        $s = jl_AbstractStringBuilder_toString(jl_StringBuilder_append0($s, $nColors));
        otcic_JsConsolePrintStream_println($c, $s);
    }
    if (!($nColors % 2 | 0)) {
        $d = $nColors / 2 | 0;
        if (var$3 >= 0) {
            $c = jl_System_out();
            $s = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_($s);
            jl_AbstractStringBuilder_append($s, $rt_s(51));
            $s = jl_AbstractStringBuilder_toString(jl_StringBuilder_append0($s, $d));
            otcic_JsConsolePrintStream_println($c, $s);
        }
        $nColors = $d - 1 | 0;
        $N = $nColors > 0 ? jl_Math_pow(var$4.$nativeString.length / (2 * $d | 0) | 0, 1.0 / $nColors) : 1.0;
        var$12 = Math.floor($N);
        if ($N - var$12 >= 0.5)
            var$12 = var$12 + 1.0;
        $n = Long_lo(Long_fromNumber(var$12));
        $faceSize = csm_Arrays_intpow($n, $nColors);
        if ($rt_imul(2 * $d | 0, $faceSize) == var$4.$nativeString.length) {
            if (var$3 >= 0) {
                $s = jl_System_out();
                $c = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_($c);
                jl_AbstractStringBuilder_append($c, $rt_s(52));
                $c = jl_AbstractStringBuilder_toString(jl_StringBuilder_append0($c, $n));
                otcic_JsConsolePrintStream_println($s, $c);
            }
            var$15 = ju_HashMap$1_iterator(ju_HashMap_keySet($colorCounts));
            $c = var$15;
            a: {
                while (ju_HashMap$AbstractMapIterator_hasNext($c)) {
                    if ((ju_HashMap_get($colorCounts, ju_HashMap$KeyIterator_next(var$15))).data[0] != $faceSize) {
                        var$3 = 0;
                        break a;
                    }
                }
                var$3 = 1;
            }
            if (!var$3) {
                $s = new jl_Error;
                var$4 = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_(var$4);
                jl_AbstractStringBuilder_append(var$4, $rt_s(53));
                var$4 = jl_StringBuilder_append0(var$4, $n);
                jl_AbstractStringBuilder_append(var$4, $rt_s(43));
                var$4 = jl_StringBuilder_append0(var$4, $d);
                jl_AbstractStringBuilder_append(var$4, $rt_s(54));
                var$4 = jl_StringBuilder_append0(var$4, $faceSize);
                jl_AbstractStringBuilder_append(var$4, $rt_s(2));
                jl_Throwable__init_($s, jl_AbstractStringBuilder_toString(var$4));
                $rt_throw($s);
            }
            return $rt_wrapArray(jl_Object, [jl_Integer__init_($n), jl_Integer__init_($d), csm_NdSolve$PuzzleIO_puzzleFromString0($n, $d, var$4, $debugLevel)]);
        }
        $s = new jl_Error;
        $colorCounts = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($colorCounts);
        jl_AbstractStringBuilder_append($colorCounts, $rt_s(55));
        var$4 = jl_StringBuilder_append0($colorCounts, var$4.$nativeString.length);
        jl_AbstractStringBuilder_append(var$4, $rt_s(56));
        var$4 = jl_StringBuilder_append0(var$4, $d);
        jl_AbstractStringBuilder_append(var$4, $rt_s(57));
        var$4 = jl_StringBuilder_append1(var$4, $N);
        jl_AbstractStringBuilder_append(var$4, $rt_s(58));
        jl_Throwable__init_($s, jl_AbstractStringBuilder_toString(var$4));
        $rt_throw($s);
    }
    $s = new jl_Error;
    var$4 = new jl_StringBuilder;
    jl_AbstractStringBuilder__init_(var$4);
    jl_AbstractStringBuilder_append(var$4, $rt_s(59));
    var$4 = jl_StringBuilder_append0(var$4, $nColors);
    jl_AbstractStringBuilder_append(var$4, $rt_s(58));
    jl_Throwable__init_($s, jl_AbstractStringBuilder_toString(var$4));
    $rt_throw($s);
},
csm_NdSolve$PuzzleIO_getSignedAxisColors = ($n, $d, $puz) => {
    let $colors, var$5, $iDim, $nIndices, $iCorner, $iSign, $sign, $coords, $index, $colorToPossibleOpposites, $nColorsSeen, $allColors, $cubieCenterIndex, $iIndex, $Color, $found, $iDim_0, $stickerIndex, $colorsOnThisCubie, $jDim, $iColor, $jColor, $possibleOpposites, $it, $oppositeColor;
    $colors = $rt_createCharMultiArray([2, $d]);
    var$5 = $colors.data;
    $iDim = 0;
    $nIndices = $n + 1 | 0;
    $iCorner = $n - 1 | 0;
    while ($iDim < $d) {
        $iSign = 0;
        while ($iSign < 2) {
            $sign = !$iSign ? (-1) : 1;
            $coords = csm_Arrays_repeat(!($n % 2 | 0) ? $rt_imul($sign, $iCorner) : 0, $d);
            $coords.data[$iDim] = $rt_imul($sign, $nIndices);
            $index = csm_NdSolve$Utils_coordsToIndex($n, $coords);
            var$5[$iDim].data[$iSign] = (csm_Arrays_get($puz, $index)).$value;
            $iSign = $iSign + 1 | 0;
        }
        $iDim = $iDim + 1 | 0;
    }
    $colorToPossibleOpposites = ju_HashMap__init_();
    $nColorsSeen = 0;
    $iCorner = 2 * $d | 0;
    $allColors = $rt_createCharArray($iCorner);
    $cubieCenterIndex = $allColors.data;
    $iDim = $n + 2 | 0;
    $nIndices = csm_Arrays_intpow($iDim, $d);
    $iIndex = 0;
    while ($iIndex < $nIndices) {
        $index = csm_Arrays_unFlatIndex($iIndex, $iDim, $d);
        if (csm_NdSolve$PuzzleManipulation_access$300($n, $d, $index)) {
            $Color = csm_Arrays_get($puz, $index);
            if (!ju_HashMap_containsKey($colorToPossibleOpposites, $Color)) {
                $found = $nColorsSeen + 1 | 0;
                $cubieCenterIndex[$nColorsSeen] = $Color.$value;
                $nColorsSeen = $found;
            }
            ju_HashMap_put($colorToPossibleOpposites, $Color, $allColors);
        }
        $iIndex = $iIndex + 1 | 0;
    }
    csm_NdSolve_access$000($nColorsSeen == $iCorner ? 1 : 0);
    $cubieCenterIndex = $rt_createIntArray($d);
    $allColors = $cubieCenterIndex.data;
    $index = $rt_createArray(jl_Character, $d).data;
    $iCorner = 0;
    $nIndices = 1 << $d;
    while ($iCorner < $nIndices) {
        $iDim_0 = 0;
        while ($iDim_0 < $d) {
            if (($iCorner >> $iDim_0 & 1) != 1)
                $allColors[$iDim_0] = 1;
            else
                $allColors[$iDim_0] = $n;
            $iDim_0 = $iDim_0 + 1 | 0;
        }
        $iDim = 0;
        while ($iDim < $d) {
            $stickerIndex = csm_Arrays_copy($cubieCenterIndex);
            $colorsOnThisCubie = $stickerIndex.data;
            $colorsOnThisCubie[$iDim] = $colorsOnThisCubie[$iDim] + (($iCorner >> $iDim & 1) == 1 ? 1 : (-1)) | 0;
            $index[$iDim] = csm_Arrays_get($puz, $stickerIndex);
            $iDim = $iDim + 1 | 0;
        }
        $iDim_0 = 0;
        while ($iDim_0 < $d) {
            $jDim = 0;
            while ($jDim < $d) {
                $iColor = $index[$iDim_0];
                $jColor = $index[$jDim];
                $possibleOpposites = ju_HashMap_get($colorToPossibleOpposites, $iColor);
                $iDim = $jColor.$value;
                $found = 0;
                a: {
                    while (true) {
                        $colorsOnThisCubie = $possibleOpposites.data;
                        if ($found >= $colorsOnThisCubie.length) {
                            $found = (-1);
                            break a;
                        }
                        if ($colorsOnThisCubie[$found] == $iDim)
                            break;
                        $found = $found + 1 | 0;
                    }
                }
                if ($found != (-1))
                    ju_HashMap_put($colorToPossibleOpposites, $iColor, csm_Arrays_delete0($possibleOpposites, $found));
                $jDim = $jDim + 1 | 0;
            }
            $iDim_0 = $iDim_0 + 1 | 0;
        }
        $iCorner = $iCorner + 1 | 0;
    }
    $it = ju_HashMap$1_iterator(ju_HashMap_keySet($colorToPossibleOpposites));
    $jColor = $it;
    while (ju_HashMap$AbstractMapIterator_hasNext($jColor)) {
        csm_NdSolve_access$000((ju_HashMap_get($colorToPossibleOpposites, ju_HashMap$KeyIterator_next($it))).data.length == 1 ? 1 : 0);
    }
    $iDim = 0;
    while ($iDim < $d) {
        $oppositeColor = (ju_HashMap_get($colorToPossibleOpposites, jl_Character__init_(var$5[$iDim].data[0]))).data[0];
        if (($n % 2 | 0) == 1)
            csm_NdSolve_access$000(var$5[$iDim].data[1] == $oppositeColor ? 1 : 0);
        else
            var$5[$iDim].data[1] = $oppositeColor;
        $iDim = $iDim + 1 | 0;
    }
    return $colors;
},
csm_NdSolve$PuzzleIO_movesFromStrings = ($moveStrings, $n, $d, $puz) => {
    let $colors, $needToKeepPuzUpdated, var$7, $iMove, $c, $tokens, $bit, $iMove_0, $iDim, var$14, $moves, var$16, $iMove_1, $slicesMask, $axes, $i, $iSign, $moveString, $faceAxis, $faceSign, $fromAxis, $fromSign, $toAxis, $temp;
    a: {
        $colors = csm_NdSolve$PuzzleIO_getSignedAxisColors($n, $d, $puz);
        $needToKeepPuzUpdated = 0;
        var$7 = $n % 2 | 0;
        if (var$7) {
            $iMove = 0;
            $c = $n - 1 | 0;
            while (true) {
                $tokens = $moveStrings.data;
                if ($iMove >= ($tokens.length - 1 | 0))
                    break;
                $tokens = (jl_String_splitByChar($tokens[$iMove], 58, 0)).data;
                $bit = $tokens.length;
                csm_NdSolve_access$000($bit != 1 && $bit != 2 ? 0 : 1);
                if ((($bit == 2 ? jl_Integer_parseInt($tokens[1]) : 1) >> ($c / 2 | 0) & 1) == 1) {
                    $needToKeepPuzUpdated = 1;
                    break a;
                }
                $iMove = $iMove + 1 | 0;
            }
        } else {
            $iMove_0 = 0;
            b: {
                while (true) {
                    $tokens = $moveStrings.data;
                    if ($iMove_0 >= ($tokens.length - 1 | 0))
                        break;
                    $c = jl_String_charAt($tokens[$iMove_0], 0);
                    $iDim = 0;
                    c: {
                        while ($iDim < $d) {
                            if ($colors.data[$iDim].data[0] == $c) {
                                $needToKeepPuzUpdated = 1;
                                break c;
                            }
                            $iDim = $iDim + 1 | 0;
                        }
                    }
                    if ($needToKeepPuzUpdated)
                        break b;
                    $iMove_0 = $iMove_0 + 1 | 0;
                }
            }
        }
    }
    var$14 = $moveStrings.data;
    $iMove = var$14.length;
    $moves = $rt_createArray($rt_arraycls($rt_intcls), $iMove);
    var$16 = $moves.data;
    $iMove_1 = 0;
    $iMove_0 = $n - 1 | 0;
    while ($iMove_1 < $iMove) {
        $moveStrings = (jl_String_splitByChar(var$14[$iMove_1], 58, 0)).data;
        $bit = $moveStrings.length;
        csm_NdSolve_access$000($bit != 1 && $bit != 2 ? 0 : 1);
        $slicesMask = $bit == 2 ? jl_Integer_parseInt($moveStrings[1]) : 1;
        $tokens = $rt_createIntArray(3).data;
        $tokens[0] = (-1);
        $tokens[1] = (-1);
        $tokens[2] = (-1);
        $axes = $rt_createIntArray(3).data;
        $axes[0] = 0;
        $axes[1] = 0;
        $axes[2] = 0;
        $i = 0;
        while ($i < 3) {
            $c = jl_String_charAt($moveStrings[0], $i);
            $iDim = 0;
            d: {
                while (true) {
                    if ($iDim >= $d)
                        break d;
                    $iSign = 0;
                    e: {
                        while (true) {
                            if ($iSign >= 2)
                                break e;
                            if ($colors.data[$iDim].data[$iSign] == $c)
                                break;
                            $iSign = $iSign + 1 | 0;
                        }
                        $tokens[$i] = $iDim;
                        $axes[$i] = ($iSign * 2 | 0) - 1 | 0;
                    }
                    if ($tokens[$i] != (-1))
                        break;
                    $iDim = $iDim + 1 | 0;
                }
            }
            if ($tokens[$i] == (-1)) {
                $puz = new jl_Error;
                $moveString = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_($moveString);
                jl_AbstractStringBuilder_append($moveString, $rt_s(60));
                jl_AbstractStringBuilder_append0($moveString, $c);
                jl_AbstractStringBuilder_append($moveString, $rt_s(61));
                jl_Throwable__init_($puz, jl_AbstractStringBuilder_toString($moveString));
                $rt_throw($puz);
            }
            $i = $i + 1 | 0;
        }
        $faceAxis = $tokens[0];
        $faceSign = $axes[0];
        $fromAxis = $tokens[1];
        $fromSign = $axes[1];
        $toAxis = $tokens[2];
        var$16[$iMove_1] = csm_NdSolve$PuzzleManipulation_makeTwist90($faceAxis, $faceSign, $fromAxis, $fromSign, $toAxis, $axes[2], $slicesMask);
        if ($needToKeepPuzUpdated && ($iMove_1 + 1 | 0) < $iMove) {
            if (!var$7) {
                $puz = csm_NdSolve$PuzzleManipulation_twist90($n, $d, $puz, var$16[$iMove_1]);
                if (($slicesMask >> ($faceSign < 0 ? 0 : $iMove_0) & 1) == 1)
                    $colors = csm_NdSolve$PuzzleIO_getSignedAxisColors($n, $d, $puz);
            } else if (($slicesMask >> ($iMove_0 / 2 | 0) & 1) == 1) {
                $moveStrings = $colors.data;
                $temp = $moveStrings[$fromAxis].data[1];
                $moveStrings[$fromAxis].data[1] = $moveStrings[$toAxis].data[0];
                $moveStrings[$toAxis].data[0] = $moveStrings[$fromAxis].data[0];
                $moveStrings[$fromAxis].data[0] = $moveStrings[$toAxis].data[1];
                $moveStrings[$toAxis].data[1] = $temp;
            }
        }
        $iMove_1 = $iMove_1 + 1 | 0;
    }
    return $moves;
},
csm_NdSolve$PuzzleIO_access$500 = ($x0, $x1, $x2, $x3) => {
    let var$5, var$6, var$7, var$8, var$9, var$10, var$11, var$12, var$13, var$14, var$15, var$16;
    var$5 = csm_NdSolve$PuzzleIO_getSignedAxisColors($x1, $x2, $x3);
    var$6 = new jl_StringBuffer;
    jl_AbstractStringBuilder__init_(var$6);
    var$7 = 0;
    var$8 = $x1 - 1 | 0;
    while (true) {
        var$9 = $x0.data;
        if (var$7 >= var$9.length)
            break;
        var$10 = var$5.data;
        var$11 = var$9[var$7].data[0];
        var$12 = var$9[var$7].data[1];
        $x2 = var$9[var$7].data[2];
        var$13 = var$9[var$7].data[3];
        var$14 = var$9[var$7].data[4];
        var$15 = var$10[var$11].data[(var$12 + 1 | 0) / 2 | 0];
        var$16 = var$10[$x2].data[0];
        $x2 = var$10[var$13].data[0];
        if (!($x1 % 2 | 0) && (var$14 >> (var$12 < 0 ? 0 : var$8) & 1) == 1) {
            $x3 = new jl_Error;
            jl_Throwable__init_($x3, $rt_s(62));
            $rt_throw($x3);
        }
        jl_AbstractStringBuilder_append0(var$6, var$15);
        jl_AbstractStringBuilder_append0(var$6, var$16);
        jl_AbstractStringBuilder_append0(var$6, $x2);
        if (var$14 != 1) {
            $x3 = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_($x3);
            jl_AbstractStringBuilder_append($x3, $rt_s(63));
            jl_AbstractStringBuilder_append(var$6, jl_AbstractStringBuilder_toString(jl_StringBuilder_append0($x3, var$14)));
        }
        jl_AbstractStringBuilder_append(var$6, $rt_s(64));
        var$7 = var$7 + 1 | 0;
    }
    return jl_String_trim(jl_AbstractStringBuilder_toString(var$6));
},
csm_NdSolve$PuzzleIO_cachedPatternLiteral$0 = () => {
    let var$1, var$2, var$3;
    var$1 = csm_NdSolve$PuzzleIO_patternLiteralCache$0;
    if (var$1 === null) {
        var$1 = jur_PatternFactory_bitSetCharClass(0, 0);
        jur_PatternFactory_addCharClassRange(var$1, 9, 14);
        jur_PatternFactory_addCharClassRange(var$1, 32, 33);
        var$1 = jur_PatternFactory_rangeSet(var$1);
        var$2 = jur_PatternFactory_finalSet();
        var$3 = jur_PatternFactory_pattern($rt_s(21), 0, jur_PatternFactory_singleSet(var$1, var$2), 0, (-1), (-1));
        var$1.$next0 = var$2;
        csm_NdSolve$PuzzleIO_patternLiteralCache$0 = var$3;
        return var$3;
    }
    return var$1;
};
function jur_Pattern() {
    let a = this; jl_Object.call(a);
    a.$source = null;
    a.$flags0 = 0;
    a.$backRefs = null;
    a.$globalGroupIndex = 0;
    a.$compCount = 0;
    a.$consCount = 0;
    a.$start1 = null;
    a.$namedGroups = null;
}
let jur_Pattern_matcher = ($this, $input) => {
    let var$2, var$3, var$4, var$5, var$6, var$7, var$8, var$9, var$10;
    var$2 = new jur_Matcher;
    var$2.$leftBound = (-1);
    var$2.$rightBound0 = (-1);
    var$2.$pat = $this;
    var$2.$start2 = $this.$start1;
    var$2.$string = $input;
    var$2.$leftBound = 0;
    var$3 = $input.$nativeString.length;
    var$2.$rightBound0 = var$3;
    var$4 = new jur_MatchResultImpl;
    var$5 = var$2.$leftBound;
    var$6 = $this.$globalGroupIndex;
    var$7 = $this.$compCount + 1 | 0;
    var$8 = $this.$consCount + 1 | 0;
    var$9 = $this.$namedGroups;
    var$4.$previousMatch = (-1);
    var$6 = var$6 + 1 | 0;
    var$4.$groupCount = var$6;
    var$4.$groupBounds = $rt_createIntArray(var$6 * 2 | 0);
    var$4.$namedGroups0 = var$9;
    var$10 = $rt_createIntArray(var$8);
    var$4.$consumers = var$10;
    ju_Arrays_fill(var$10, (-1));
    if (var$7 > 0)
        var$4.$compQuantCounters = $rt_createIntArray(var$7);
    ju_Arrays_fill(var$4.$groupBounds, (-1));
    jur_MatchResultImpl_reset(var$4, $input, var$5, var$3);
    var$2.$matchResult = var$4;
    var$4.$anchoringBounds = 1;
    return var$2;
},
jl_IndexOutOfBoundsException = $rt_classWithoutFields(jl_RuntimeException),
jur_MatchResult = $rt_classWithoutFields(0);
function jur_Matcher() {
    let a = this; jl_Object.call(a);
    a.$pat = null;
    a.$start2 = null;
    a.$string = null;
    a.$matchResult = null;
    a.$leftBound = 0;
    a.$rightBound0 = 0;
    a.$appendPos = 0;
    a.$replacement = null;
    a.$processedRepl = null;
    a.$replacementParts = null;
}
let jur_Matcher_processReplacement = ($this, $replacement) => {
    let $res, $sb, $i, $repl, $index, $replacementPos, $nextBackSlashed, var$9, $gr, $group, $$je;
    $res = $this.$replacement;
    if ($res !== null && jl_String_equals($res, $replacement)) {
        if ($this.$replacementParts !== null) {
            $sb = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_($sb);
            $i = 0;
            while (true) {
                $replacement = $this.$replacementParts;
                if ($i >= $replacement.$size0)
                    break;
                jl_AbstractStringBuilder_append1($sb, ju_ArrayList_get($replacement, $i));
                $i = $i + 1 | 0;
            }
            return jl_AbstractStringBuilder_toString($sb);
        }
        return $this.$processedRepl;
    }
    $this.$replacement = $replacement;
    $repl = jl_String_toCharArray($replacement);
    $res = new jl_StringBuilder;
    jl_AbstractStringBuilder__init_($res);
    $this.$replacementParts = null;
    $index = 0;
    $replacementPos = 0;
    $nextBackSlashed = 0;
    a: {
        b: while (true) {
            var$9 = $repl.data;
            $i = var$9.length;
            if ($index >= $i) {
                $replacement = $this.$replacementParts;
                if ($replacement !== null) {
                    $gr = $res.$length0;
                    if ($replacementPos != $gr)
                        ju_ArrayList_add($replacement, jl_StringBuilder_subSequence($res, $replacementPos, $gr));
                }
                return jl_AbstractStringBuilder_toString($res);
            }
            if (var$9[$index] == 92 && !$nextBackSlashed) {
                $nextBackSlashed = 1;
                $index = $index + 1 | 0;
            }
            c: {
                if (!$nextBackSlashed) {
                    if (var$9[$index] == 36) {
                        if ($this.$replacementParts === null)
                            $this.$replacementParts = ju_ArrayList__init_();
                        d: {
                            try {
                                $replacement = new jl_String;
                                $index = $index + 1 | 0;
                                jl_String__init_2($replacement, $repl, $index, 1);
                                $gr = jl_Integer_parseInt($replacement);
                                if ($replacementPos != jl_StringBuilder_length($res)) {
                                    ju_ArrayList_add($this.$replacementParts, jl_StringBuilder_subSequence($res, $replacementPos, jl_StringBuilder_length($res)));
                                    $replacementPos = jl_StringBuilder_length($res);
                                    break d;
                                }
                                break d;
                            } catch ($$e) {
                                $$je = $rt_wrapException($$e);
                                if ($$je instanceof jl_Exception) {
                                    break a;
                                } else {
                                    throw $$e;
                                }
                            }
                        }
                        try {
                            ju_ArrayList_add($this.$replacementParts, jur_Matcher$1__init_($this, $gr));
                            $group = jur_Matcher_group($this, $gr);
                            $replacementPos = $replacementPos + jl_String_length($group) | 0;
                            jl_StringBuilder_append($res, $group);
                            break c;
                        } catch ($$e) {
                            $$je = $rt_wrapException($$e);
                            if ($$je instanceof jl_Exception) {
                                break a;
                            } else {
                                throw $$e;
                            }
                        }
                    }
                    jl_AbstractStringBuilder_append0($res, var$9[$index]);
                } else {
                    if ($index >= $i)
                        break b;
                    jl_AbstractStringBuilder_append0($res, var$9[$index]);
                    $nextBackSlashed = 0;
                }
            }
            $index = $index + 1 | 0;
        }
        $replacement = new jl_IndexOutOfBoundsException;
        jl_RuntimeException__init_($replacement);
        $rt_throw($replacement);
    }
    $replacement = new jl_IllegalArgumentException;
    jl_Throwable__init_($replacement, $rt_s(2));
    $rt_throw($replacement);
},
jur_Matcher_replaceAll = ($this, $replacement) => {
    let $sb, var$3, var$4, var$5;
    $sb = new jl_StringBuffer;
    jl_AbstractStringBuilder__init_($sb);
    $this.$leftBound = 0;
    var$3 = $this.$string.$nativeString.length;
    $this.$rightBound0 = var$3;
    jur_MatchResultImpl_reset($this.$matchResult, $this.$string, $this.$leftBound, var$3);
    $this.$appendPos = 0;
    $this.$replacement = null;
    $this.$matchResult.$previousMatch = (-1);
    while (jur_Matcher_find0($this)) {
        $this.$processedRepl = jur_Matcher_processReplacement($this, $replacement);
        var$4 = $this.$string;
        var$5 = $this.$appendPos;
        var$3 = jur_Matcher_start($this);
        jl_StringBuffer_append($sb, jl_String_substring(var$4, var$5, var$3));
        jl_AbstractStringBuilder_append($sb, $this.$processedRepl);
        $this.$appendPos = jur_Matcher_end($this);
    }
    $replacement = $this.$string;
    var$5 = $this.$appendPos;
    $replacement = $replacement;
    return jl_AbstractStringBuilder_toString(jl_StringBuffer_append($sb, jl_String_substring($replacement, var$5, $replacement.$nativeString.length)));
},
jur_Matcher_group = ($this, $group) => {
    let var$2, var$3, var$4;
    var$2 = $this.$matchResult;
    if (jur_MatchResultImpl_start(var$2, $group) >= 0) {
        var$3 = var$2.$string0;
        var$4 = jur_MatchResultImpl_start(var$2, $group);
        $group = jur_MatchResultImpl_end0(var$2, $group);
        var$2 = jl_String_substring(var$3, var$4, $group);
    } else
        var$2 = null;
    return var$2;
},
jur_Matcher_find = ($this, $start) => {
    let $stringLength, var$3, var$4, var$5, var$6;
    $stringLength = $this.$string.$nativeString.length;
    if ($start >= 0 && $start <= $stringLength) {
        jur_MatchResultImpl_reset($this.$matchResult, null, (-1), (-1));
        var$3 = $this.$matchResult;
        var$3.$mode = 1;
        var$3.$startIndex = $start;
        $stringLength = var$3.$previousMatch;
        if ($stringLength < 0)
            $stringLength = $start;
        var$3.$previousMatch = $stringLength;
        var$4 = $this.$start2;
        var$5 = $this.$string;
        var$4 = var$4;
        $stringLength = jur_AbstractSet_find(var$4.$kid, $start, var$5, var$3);
        if ($stringLength >= 0) {
            $start = var$4.$groupIndex;
            var$3.$groupBounds.data[$start * 2 | 0] = $stringLength;
        }
        if ($stringLength == (-1))
            $this.$matchResult.$hitEnd = 1;
        if ($stringLength >= 0) {
            var$3 = $this.$matchResult;
            if (var$3.$valid) {
                var$6 = var$3.$groupBounds.data;
                if (var$6[0] == (-1)) {
                    $stringLength = var$3.$startIndex;
                    var$6[0] = $stringLength;
                    var$6[1] = $stringLength;
                }
                var$3.$previousMatch = jur_MatchResultImpl_end(var$3);
                return 1;
            }
        }
        $this.$matchResult.$startIndex = (-1);
        return 0;
    }
    var$3 = new jl_IndexOutOfBoundsException;
    jl_Throwable__init_(var$3, jl_String_valueOf0($start));
    $rt_throw(var$3);
},
jur_Matcher_find0 = $this => {
    let $length, var$2, var$3;
    $length = $this.$string.$nativeString.length;
    var$2 = $this.$matchResult;
    if (!var$2.$transparentBounds)
        $length = $this.$rightBound0;
    if (var$2.$startIndex >= 0 && var$2.$mode == 1) {
        var$2.$startIndex = jur_MatchResultImpl_end(var$2);
        if (jur_MatchResultImpl_end($this.$matchResult) == jur_MatchResultImpl_start($this.$matchResult, 0)) {
            var$2 = $this.$matchResult;
            var$2.$startIndex = var$2.$startIndex + 1 | 0;
        }
        var$3 = $this.$matchResult.$startIndex;
        return var$3 <= $length && jur_Matcher_find($this, var$3) ? 1 : 0;
    }
    return jur_Matcher_find($this, $this.$leftBound);
},
jur_Matcher_start = $this => {
    return jur_MatchResultImpl_start($this.$matchResult, 0);
},
jur_Matcher_end = $this => {
    return jur_MatchResultImpl_end0($this.$matchResult, 0);
},
ju_Map = $rt_classWithoutFields(0);
function ju_AbstractMap() {
    jl_Object.call(this);
    this.$cachedKeySet = null;
}
let jl_Cloneable = $rt_classWithoutFields(0);
function ju_HashMap() {
    let a = this; ju_AbstractMap.call(a);
    a.$elementCount = 0;
    a.$elementData = null;
    a.$modCount0 = 0;
    a.$loadFactor = 0.0;
    a.$threshold = 0;
}
let ju_HashMap__init_0 = $this => {
    let var$1;
    var$1 = ju_HashMap_calculateCapacity(16);
    $this.$elementCount = 0;
    $this.$elementData = $rt_createArray(ju_HashMap$HashEntry, var$1);
    $this.$loadFactor = 0.75;
    ju_HashMap_computeThreshold($this);
},
ju_HashMap__init_ = () => {
    let var_0 = new ju_HashMap();
    ju_HashMap__init_0(var_0);
    return var_0;
},
ju_HashMap_calculateCapacity = $x => {
    let var$2;
    if ($x < 1073741824) {
        if ($x) {
            var$2 = $x - 1 | 0;
            $x = var$2 | var$2 >> 1;
            $x = $x | $x >> 2;
            $x = $x | $x >> 4;
            $x = $x | $x >> 8;
            return ($x | $x >> 16) + 1 | 0;
        }
        return 16;
    }
    return 1073741824;
},
ju_HashMap_computeThreshold = $this => {
    $this.$threshold = $rt_doubleToInt($this.$elementData.data.length * $this.$loadFactor);
},
ju_HashMap_containsKey = ($this, $key) => {
    return ju_HashMap_entryByKey($this, $key) !== null ? 1 : 0;
},
ju_HashMap_get = ($this, $key) => {
    let $m;
    $m = ju_HashMap_entryByKey($this, $key);
    if ($m !== null)
        return $m.$value1;
    return null;
},
ju_HashMap_entryByKey = ($this, $key) => {
    let $hash, $m;
    if ($key !== null) {
        $hash = $key.$hashCode();
        $m = ju_HashMap_findNonNullKeyEntry($this, $key, $hash & ($this.$elementData.data.length - 1 | 0), $hash);
    } else
        $m = ju_HashMap_findNullKeyEntry($this);
    return $m;
},
ju_HashMap_findNonNullKeyEntry = ($this, $key, $index, $keyHash) => {
    let $m, var$5;
    $m = $this.$elementData.data[$index];
    while ($m !== null) {
        if ($m.$origKeyHash == $keyHash) {
            var$5 = $m.$key;
            if ($key !== var$5 && !$key.$equals(var$5) ? 0 : 1)
                break;
        }
        $m = $m.$next1;
    }
    return $m;
},
ju_HashMap_findNullKeyEntry = $this => {
    let $m;
    $m = $this.$elementData.data[0];
    while ($m !== null && $m.$key !== null) {
        $m = $m.$next1;
    }
    return $m;
},
ju_HashMap_keySet = $this => {
    let var$1;
    if ($this.$cachedKeySet === null) {
        var$1 = new ju_HashMap$1;
        var$1.$this$00 = $this;
        $this.$cachedKeySet = var$1;
    }
    return $this.$cachedKeySet;
},
ju_HashMap_put = ($this, $key, $value) => {
    let var$3, var$4, var$5;
    if ($key !== null) {
        var$3 = $key.$hashCode();
        var$4 = var$3 & ($this.$elementData.data.length - 1 | 0);
        var$5 = ju_HashMap_findNonNullKeyEntry($this, $key, var$4, var$3);
        if (var$5 === null) {
            $this.$modCount0 = $this.$modCount0 + 1 | 0;
            var$5 = ju_HashMap_createHashedEntry($this, $key, var$4, var$3);
            var$3 = $this.$elementCount + 1 | 0;
            $this.$elementCount = var$3;
            if (var$3 > $this.$threshold)
                ju_HashMap_rehash($this);
        }
    } else {
        var$5 = ju_HashMap_findNullKeyEntry($this);
        if (var$5 === null) {
            $this.$modCount0 = $this.$modCount0 + 1 | 0;
            var$5 = ju_HashMap_createHashedEntry($this, null, 0, 0);
            var$3 = $this.$elementCount + 1 | 0;
            $this.$elementCount = var$3;
            if (var$3 > $this.$threshold)
                ju_HashMap_rehash($this);
        }
    }
    $key = var$5.$value1;
    var$5.$value1 = $value;
    return $key;
},
ju_HashMap_createHashedEntry = ($this, $key, $index, $hash) => {
    let $entry, var$5, var$6;
    $entry = new ju_HashMap$HashEntry;
    var$5 = null;
    $entry.$key = $key;
    $entry.$value1 = var$5;
    $entry.$origKeyHash = $hash;
    var$6 = $this.$elementData.data;
    $entry.$next1 = var$6[$index];
    var$6[$index] = $entry;
    return $entry;
},
ju_HashMap_rehash = $this => {
    let var$1, var$2, var$3, var$4, var$5, var$6, var$7, var$8;
    var$1 = $this.$elementData.data.length;
    var$1 = ju_HashMap_calculateCapacity(var$1 ? var$1 << 1 : 1);
    var$2 = $rt_createArray(ju_HashMap$HashEntry, var$1);
    var$3 = var$2.data;
    var$4 = 0;
    var$5 = var$1 - 1 | 0;
    while (true) {
        var$6 = $this.$elementData.data;
        if (var$4 >= var$6.length)
            break;
        var$7 = var$6[var$4];
        var$6[var$4] = null;
        while (var$7 !== null) {
            var$1 = var$7.$origKeyHash & var$5;
            var$8 = var$7.$next1;
            var$7.$next1 = var$3[var$1];
            var$3[var$1] = var$7;
            var$7 = var$8;
        }
        var$4 = var$4 + 1 | 0;
    }
    $this.$elementData = var$2;
    ju_HashMap_computeThreshold($this);
},
jl_System = $rt_classWithoutFields(),
jl_System_outCache = null,
jl_System_errCache = null,
jl_System_out = () => {
    let var$1;
    if (jl_System_outCache === null) {
        var$1 = new otcic_JSStdoutPrintStream;
        otcic_JsConsolePrintStream__init_(var$1);
        jl_System_outCache = var$1;
    }
    return jl_System_outCache;
},
jl_System_err = () => {
    let var$1;
    if (jl_System_errCache === null) {
        var$1 = new otcic_JSStderrPrintStream;
        otcic_JsConsolePrintStream__init_(var$1);
        jl_System_errCache = var$1;
    }
    return jl_System_errCache;
},
jl_System_arraycopy = ($src, $srcPos, $dest, $destPos, $length) => {
    let $srcType, $targetType, $srcArray, $i, var$10, var$11, var$12, $elem;
    if ($src !== null && $dest !== null) {
        if ($srcPos >= 0 && $destPos >= 0 && $length >= 0 && ($srcPos + $length | 0) <= jlr_Array_getLength($src) && ($destPos + $length | 0) <= jlr_Array_getLength($dest)) {
            a: {
                b: {
                    if ($src !== $dest) {
                        $srcType = jl_Class_getComponentType(jl_Object_getClass($src));
                        $targetType = jl_Class_getComponentType(jl_Object_getClass($dest));
                        if ($srcType !== null && $targetType !== null) {
                            if ($srcType === $targetType)
                                break b;
                            if (!jl_Class_isPrimitive($srcType) && !jl_Class_isPrimitive($targetType)) {
                                $srcArray = $src;
                                $i = 0;
                                var$10 = $srcPos;
                                while ($i < $length) {
                                    c: {
                                        var$11 = $srcArray.data;
                                        var$12 = var$10 + 1 | 0;
                                        $elem = var$11[var$10];
                                        if ($elem !== null) {
                                            $elem = jl_Object_getClass($elem);
                                            if ($rt_isAssignable($elem.$classInfo, $targetType.$classInfo)) {
                                                var$10 = 1;
                                                break c;
                                            }
                                        }
                                        var$10 = 0;
                                    }
                                    if (!var$10) {
                                        jl_System_doArrayCopy($src, $srcPos, $dest, $destPos, $i);
                                        $src = new jl_ArrayStoreException;
                                        jl_RuntimeException__init_($src);
                                        $rt_throw($src);
                                    }
                                    $i = $i + 1 | 0;
                                    var$10 = var$12;
                                }
                                jl_System_doArrayCopy($src, $srcPos, $dest, $destPos, $length);
                                return;
                            }
                            if (!jl_Class_isPrimitive($srcType))
                                break a;
                            if (jl_Class_isPrimitive($targetType))
                                break b;
                            else
                                break a;
                        }
                        $src = new jl_ArrayStoreException;
                        jl_RuntimeException__init_($src);
                        $rt_throw($src);
                    }
                }
                jl_System_doArrayCopy($src, $srcPos, $dest, $destPos, $length);
                return;
            }
            $src = new jl_ArrayStoreException;
            jl_RuntimeException__init_($src);
            $rt_throw($src);
        }
        $src = new jl_IndexOutOfBoundsException;
        jl_RuntimeException__init_($src);
        $rt_throw($src);
    }
    $dest = new jl_NullPointerException;
    jl_Throwable__init_($dest, $rt_s(65));
    $rt_throw($dest);
},
jl_System_fastArraycopy = ($src, $srcPos, $dest, $destPos, $length) => {
    if ($srcPos >= 0 && $destPos >= 0 && $length >= 0 && ($srcPos + $length | 0) <= jl_System_fastArrayLength($src) && ($destPos + $length | 0) <= jl_System_fastArrayLength($dest)) {
        jl_System_doArrayCopy($src, $srcPos, $dest, $destPos, $length);
        return;
    }
    $src = new jl_IndexOutOfBoundsException;
    jl_RuntimeException__init_($src);
    $rt_throw($src);
},
jl_System_fastArrayLength = $obj => {
    return $rt_arrayLength($obj);
},
jl_System_doArrayCopy = (var$1, var$2, var$3, var$4, var$5) => {
    if (var$5 !== 0) {
        if (typeof var$1.data.buffer !== 'undefined' && typeof var$3.data.set === 'function') {
            var$3.data.set(var$1.data.subarray(var$2, var$2 + var$5), var$4);
        } else if (var$1 !== var$3 || var$4 < var$2) {
            for (let i = 0;i < var$5;i = i + 1 | 0) {
                var$3.data[var$4++] = var$1.data[var$2++];
            }
        } else {
            var$2 = var$2 + var$5 | 0;
            var$4 = var$4 + var$5 | 0;
            for (let i = 0;i < var$5;i = i + 1 | 0) {
                var$3.data[ --var$4] = var$1.data[ --var$2];
            }
        }
    }
},
jl_System_currentTimeMillis = () => {
    return Long_fromNumber((new Date()).getTime());
},
jl_Error = $rt_classWithoutFields(jl_Throwable),
jl_Error__init_0 = ($this, var$1) => {
    jl_Throwable__init_($this, var$1);
},
jl_Error__init_ = var_0 => {
    let var_1 = new jl_Error();
    jl_Error__init_0(var_1, var_0);
    return var_1;
},
jl_Math = $rt_classWithoutFields(),
jl_Math_pow = ($x, $y) => {
    return jl_Math_powImpl($x, $y);
},
jl_Math_powImpl = (var$1, var$2) => {
    return Math.pow(var$1, var$2);
},
jl_Math_min = (var$1, var$2) => {
    if (var$1 < var$2)
        var$2 = var$1;
    return var$2;
},
jl_Math_max = ($a, $b) => {
    if ($a > $b)
        $b = $a;
    return $b;
},
jl_Math_abs = $n => {
    if ($n < 0)
        $n =  -$n | 0;
    return $n;
},
csm_Arrays = $rt_classWithoutFields(),
csm_Arrays_Assert = $condition => {
    let var$2;
    if (!$condition) {
        var$2 = new jl_Error;
        jl_Throwable__init_(var$2, $rt_s(16));
        $rt_throw(var$2);
    }
},
csm_Arrays_get = ($array, $index) => {
    let $i, var$4;
    $i = 0;
    while (true) {
        var$4 = $index.data;
        if ($i >= var$4.length)
            break;
        $array = jlr_Array_get($array, var$4[$i]);
        $i = $i + 1 | 0;
    }
    return $array;
},
csm_Arrays_set = ($array, $index, $val) => {
    let var$4, $i;
    $index = $index.data;
    var$4 = $index.length;
    csm_Arrays_Assert(var$4 > 0 ? 1 : 0);
    $i = 0;
    var$4 = var$4 - 1 | 0;
    while ($i < var$4) {
        $array = jlr_Array_get($array, $index[$i]);
        $i = $i + 1 | 0;
    }
    jlr_Array_set($array, $index[var$4], $val);
},
csm_Arrays_unFlatIndex0 = ($index, $i, $n, $d) => {
    let $j, var$6;
    $j = 0;
    var$6 = $d - 1 | 0;
    while ($j < $d) {
        $index.data[var$6 - $j | 0] = $i % $n | 0;
        $i = $i / $n | 0;
        $j = $j + 1 | 0;
    }
},
csm_Arrays_unFlatIndex = ($i, $n, $d) => {
    let $index, var$5, $j, var$7;
    $index = $rt_createIntArray($d);
    var$5 = $index.data;
    $j = 0;
    var$7 = $d - 1 | 0;
    while ($j < $d) {
        var$5[var$7 - $j | 0] = $i % $n | 0;
        $i = $i / $n | 0;
        $j = $j + 1 | 0;
    }
    return $index;
},
csm_Arrays_repeat0 = ($x, $n, $d) => {
    let $result, var$5, $i, var$7;
    if ($d) {
        $result = $rt_createArray(jl_Object, $n);
        var$5 = $result.data;
        $i = 0;
        var$7 = $d - 1 | 0;
        while ($i < $n) {
            var$5[$i] = csm_Arrays_repeat0($x, $n, var$7);
            $i = $i + 1 | 0;
        }
        return $result;
    }
    return $x;
},
csm_Arrays_intpow = ($n, $d) => {
    let $result, $i;
    $result = 1;
    $i = 0;
    while ($i < $d) {
        $result = $rt_imul($result, $n);
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_intdet = $M => {
    let var$2;
    $M = $M.data;
    var$2 = $M.length;
    if (var$2 != 3) {
        if (var$2 == 4)
            return (($rt_imul($M[0].data[0], ($rt_imul($M[1].data[1], $rt_imul($M[2].data[2], $M[3].data[3]) - $rt_imul($M[2].data[3], $M[3].data[2]) | 0) - $rt_imul($M[1].data[2], $rt_imul($M[2].data[1], $M[3].data[3]) - $rt_imul($M[2].data[3], $M[3].data[1]) | 0) | 0) + $rt_imul($M[1].data[3], $rt_imul($M[2].data[1], $M[3].data[2]) - $rt_imul($M[2].data[2], $M[3].data[1]) | 0) | 0) - $rt_imul($M[0].data[1], ($rt_imul($M[1].data[0], $rt_imul($M[2].data[2], $M[3].data[3]) - $rt_imul($M[2].data[3], $M[3].data[2])
            | 0) - $rt_imul($M[1].data[2], $rt_imul($M[2].data[0], $M[3].data[3]) - $rt_imul($M[2].data[3], $M[3].data[0]) | 0) | 0) + $rt_imul($M[1].data[3], $rt_imul($M[2].data[0], $M[3].data[2]) - $rt_imul($M[2].data[2], $M[3].data[0]) | 0) | 0) | 0) + $rt_imul($M[0].data[2], ($rt_imul($M[1].data[0], $rt_imul($M[2].data[1], $M[3].data[3]) - $rt_imul($M[2].data[3], $M[3].data[1]) | 0) - $rt_imul($M[1].data[1], $rt_imul($M[2].data[0], $M[3].data[3]) - $rt_imul($M[2].data[3], $M[3].data[0]) | 0) | 0) + $rt_imul($M[1].data[3],
            $rt_imul($M[2].data[0], $M[3].data[1]) - $rt_imul($M[2].data[1], $M[3].data[0]) | 0) | 0) | 0) - $rt_imul($M[0].data[3], ($rt_imul($M[1].data[0], $rt_imul($M[2].data[1], $M[3].data[2]) - $rt_imul($M[2].data[2], $M[3].data[1]) | 0) - $rt_imul($M[1].data[1], $rt_imul($M[2].data[0], $M[3].data[2]) - $rt_imul($M[2].data[2], $M[3].data[0]) | 0) | 0) + $rt_imul($M[1].data[2], $rt_imul($M[2].data[0], $M[3].data[1]) - $rt_imul($M[2].data[1], $M[3].data[0]) | 0) | 0) | 0;
        csm_Arrays_Assert(0);
        return 0;
    }
    return ($rt_imul($M[0].data[0], $rt_imul($M[1].data[1], $M[2].data[2]) - $rt_imul($M[1].data[2], $M[2].data[1]) | 0) - $rt_imul($M[0].data[1], $rt_imul($M[1].data[0], $M[2].data[2]) - $rt_imul($M[1].data[2], $M[2].data[0]) | 0) | 0) + $rt_imul($M[0].data[2], $rt_imul($M[1].data[0], $M[2].data[1]) - $rt_imul($M[1].data[1], $M[2].data[0]) | 0) | 0;
},
csm_Arrays_toString = $array => {
    let $sb;
    $sb = new jl_StringBuffer;
    jl_AbstractStringBuilder__init_($sb);
    csm_Arrays__toString($array, $sb);
    return jl_AbstractStringBuilder_toString($sb);
},
csm_Arrays__toString = ($array, $sb) => {
    let $map, $it, $key, $value, $arrayList, $n, $i, $n_0;
    if ($array !== null) {
        if (jl_Object_getClass($array) !== $rt_cls(jl_String)) {
            if (jl_Object_getClass($array) !== $rt_cls(jl_Character)) {
                if (!jl_Class_isArray(jl_Object_getClass($array))) {
                    if (!($array instanceof ju_ArrayList)) {
                        if ($rt_isInstance($array, ju_Map)) {
                            $map = $array;
                            jl_AbstractStringBuilder_append($sb, $rt_s(66));
                            $it = ($map.$keySet()).$iterator();
                            while ($it.$hasNext()) {
                                $key = $it.$next();
                                $value = $map.$get1($key);
                                csm_Arrays__toString($key, $sb);
                                jl_AbstractStringBuilder_append($sb, $rt_s(67));
                                csm_Arrays__toString($value, $sb);
                                if ($it.$hasNext())
                                    jl_AbstractStringBuilder_append($sb, $rt_s(68));
                            }
                            jl_AbstractStringBuilder_append($sb, $rt_s(69));
                        } else
                            jl_AbstractStringBuilder_append($sb, $array.$toString());
                    } else {
                        $arrayList = $array;
                        jl_AbstractStringBuilder_append($sb, $rt_s(70));
                        $n = $arrayList.$size0;
                        $i = 0;
                        while ($i < $n) {
                            csm_Arrays__toString(ju_ArrayList_get($arrayList, $i), $sb);
                            $i = $i + 1 | 0;
                            if ($i < $n)
                                jl_AbstractStringBuilder_append($sb, $rt_s(71));
                        }
                        jl_AbstractStringBuilder_append($sb, $rt_s(72));
                    }
                } else {
                    jl_AbstractStringBuilder_append($sb, $rt_s(73));
                    $n_0 = jlr_Array_getLength($array);
                    $i = 0;
                    while ($i < $n_0) {
                        csm_Arrays__toString(jlr_Array_get($array, $i), $sb);
                        $i = $i + 1 | 0;
                        if ($i < $n_0)
                            jl_AbstractStringBuilder_append($sb, $rt_s(71));
                    }
                    jl_AbstractStringBuilder_append($sb, $rt_s(74));
                }
            } else {
                $map = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_($map);
                jl_AbstractStringBuilder_append0($map, 39);
                jl_AbstractStringBuilder_append($map, $array.$toString());
                jl_AbstractStringBuilder_append0($map, 39);
                jl_AbstractStringBuilder_append($sb, jl_AbstractStringBuilder_toString($map));
            }
        } else {
            $map = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_($map);
            jl_AbstractStringBuilder_append0($map, 34);
            jl_AbstractStringBuilder_append($map, $array.$toString());
            jl_AbstractStringBuilder_append0($map, 34);
            jl_AbstractStringBuilder_append($sb, jl_AbstractStringBuilder_toString($map));
        }
    } else
        jl_AbstractStringBuilder_append($sb, $rt_s(1));
},
csm_Arrays_addAll = ($arrayList, $array) => {
    let $n, $i;
    $n = jlr_Array_getLength($array);
    $i = 0;
    while ($i < $n) {
        ju_ArrayList_add($arrayList, jlr_Array_get($array, $i));
        $i = $i + 1 | 0;
    }
},
csm_Arrays_copy = $array => {
    let $result, var$3, $i, var$5;
    $array = $array.data;
    $result = $rt_createIntArray($array.length);
    var$3 = $result.data;
    $i = 0;
    var$5 = var$3.length;
    while ($i < var$5) {
        var$3[$i] = $array[$i];
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_shallowCopy = $array => {
    let $result, var$3, $i, var$5;
    $array = $array.data;
    $result = $rt_createArray($rt_arraycls($rt_intcls), $array.length);
    var$3 = $result.data;
    $i = 0;
    var$5 = var$3.length;
    while ($i < var$5) {
        var$3[$i] = $array[$i];
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_deepCopy = $array => {
    let $result, var$3, $i, var$5;
    $array = $array.data;
    $result = $rt_createArray($rt_arraycls($rt_intcls), $array.length);
    var$3 = $result.data;
    $i = 0;
    var$5 = var$3.length;
    while ($i < var$5) {
        var$3[$i] = csm_Arrays_copy($array[$i]);
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_repeat = ($x, $n) => {
    let $result, var$4, $i;
    $result = $rt_createIntArray($n);
    var$4 = $result.data;
    $i = 0;
    $n = var$4.length;
    while ($i < $n) {
        var$4[$i] = $x;
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_nIndicesDifferent = ($a, $b) => {
    let $nDifferent, $i, var$5, var$6;
    $nDifferent = 0;
    $i = 0;
    while (true) {
        var$5 = $a.data;
        if ($i >= var$5.length)
            break;
        var$6 = $b.data;
        if (var$5[$i] != var$6[$i])
            $nDifferent = $nDifferent + 1 | 0;
        $i = $i + 1 | 0;
    }
    return $nDifferent;
},
csm_Arrays_concat0 = $arrays => {
    let var$2, $totalLength, $i, $result, $offset, $thisLength;
    $arrays = $arrays.data;
    var$2 = $arrays.length;
    if (var$2) {
        $totalLength = 0;
        $i = 0;
        while ($i < var$2) {
            $totalLength = $totalLength + jlr_Array_getLength($arrays[$i]) | 0;
            $i = $i + 1 | 0;
        }
        $result = jlr_Array_newInstance(jl_Class_getComponentType(jl_Object_getClass($arrays[0])), $totalLength);
        $offset = 0;
        $i = 0;
        while ($i < var$2) {
            $thisLength = jlr_Array_getLength($arrays[$i]);
            jl_System_arraycopy($arrays[$i], 0, $result, $offset, $thisLength);
            $offset = $offset + $thisLength | 0;
            $i = $i + 1 | 0;
        }
        return $result;
    }
    return $rt_createArray(jl_Object, 0);
};
let csm_Arrays_concat4 = ($array0, $array1, $array2, $array3) => {
    return csm_Arrays_concat0($rt_wrapArray(jl_Object, [$array0, $array1, $array2, $array3]));
},
csm_Arrays_insert0 = ($array, $index, $itemToInsert) => {
    let $n, $result;
    $n = jlr_Array_getLength($array);
    $result = jlr_Array_newInstance(jl_Class_getComponentType(jl_Object_getClass($array)), $n + 1 | 0);
    jl_System_arraycopy($array, 0, $result, 0, $index);
    jlr_Array_set($result, $index, $itemToInsert);
    jl_System_arraycopy($array, $index, $result, $index + 1 | 0, $n - $index | 0);
    return $result;
},
csm_Arrays_deleteRange0 = ($array, $index, $nToDelete) => {
    let $n, $result;
    $n = jlr_Array_getLength($array);
    $result = jlr_Array_newInstance(jl_Class_getComponentType(jl_Object_getClass($array)), $n - $nToDelete | 0);
    jl_System_arraycopy($array, 0, $result, 0, $index);
    jl_System_arraycopy($array, $index + $nToDelete | 0, $result, $index, ($n - $index | 0) - $nToDelete | 0);
    return $result;
},
csm_Arrays_delete0 = ($array, $index) => {
    return csm_Arrays_deleteRange0($array, $index, 1);
},
csm_Arrays_append1 = ($array, $itemToAppend) => {
    return csm_Arrays_insert0($array, jlr_Array_getLength($array), $itemToAppend);
},
csm_Arrays_insert = ($array, $index, $itemToInsert) => {
    return csm_Arrays_insert0($array, $index, $itemToInsert);
},
csm_Arrays_append = ($array, $itemToAppend) => {
    return csm_Arrays_append1($array, $itemToAppend);
},
csm_Arrays_append0 = ($array, $itemToAppend) => {
    return csm_Arrays_append1($array, $itemToAppend);
},
csm_Arrays_concat = ($a, $b) => {
    return csm_Arrays_concat0($rt_wrapArray(jl_Object, [$a, $b]));
},
csm_Arrays_concat3 = ($a, $b, $c) => {
    return csm_Arrays_concat0($rt_wrapArray(jl_Object, [$a, $b, $c]));
},
csm_Arrays_subArray = ($array, $start, $n) => {
    let var$4;
    var$4 = jlr_Array_newInstance(jl_Class_getComponentType(jl_Object_getClass($array)), $n);
    jl_System_arraycopy($array, $start, var$4, 0, $n);
    return var$4;
},
csm_Arrays_delete = ($array, $index) => {
    return csm_Arrays_delete0($array, $index);
},
csm_Arrays_deleteRange = ($array, $index, $nToDelete) => {
    return csm_Arrays_deleteRange0($array, $index, $nToDelete);
},
csm_Arrays_clamp = ($array, $a, $b) => {
    let var$4, $result, var$6, $i;
    $array = $array.data;
    var$4 = $array.length;
    $result = $rt_createIntArray(var$4);
    var$6 = $result.data;
    $i = 0;
    while ($i < var$4) {
        var$6[$i] = $array[$i] > $a ? ($array[$i] >= $b ? $b : $array[$i]) : $a;
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_plus = ($a, $b) => {
    let $i, $result, var$5, var$6;
    $a = $a.data;
    $b = $b.data;
    $i = $a.length;
    csm_Arrays_Assert($i == $b.length ? 1 : 0);
    $result = $rt_createIntArray($i);
    var$5 = $result.data;
    $i = 0;
    var$6 = var$5.length;
    while ($i < var$6) {
        var$5[$i] = $a[$i] + $b[$i] | 0;
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_minus = ($a, $b) => {
    let $i, $result, var$5, var$6;
    $a = $a.data;
    $b = $b.data;
    $i = $a.length;
    csm_Arrays_Assert($i == $b.length ? 1 : 0);
    $result = $rt_createIntArray($i);
    var$5 = $result.data;
    $i = 0;
    var$6 = var$5.length;
    while ($i < var$6) {
        var$5[$i] = $a[$i] - $b[$i] | 0;
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_minus0 = $x => {
    let $result, var$3, $i, var$5;
    $x = $x.data;
    $result = $rt_createIntArray($x.length);
    var$3 = $result.data;
    $i = 0;
    var$5 = var$3.length;
    while ($i < var$5) {
        var$3[$i] =  -$x[$i] | 0;
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_average = ($a, $b) => {
    let var$3, $result, var$5, $i, var$7;
    $a = $a.data;
    $b = $b.data;
    var$3 = $a.length;
    csm_Arrays_Assert(var$3 == $b.length ? 1 : 0);
    $result = $rt_createIntArray(var$3);
    var$5 = $result.data;
    $i = 0;
    var$7 = var$5.length;
    while ($i < var$7) {
        csm_Arrays_Assert(!(($a[$i] + $b[$i] | 0) % 2 | 0) ? 1 : 0);
        var$5[$i] = ($a[$i] + $b[$i] | 0) / 2 | 0;
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_normSqrd = $array => {
    let $result, $i, var$4;
    $result = 0;
    $i = 0;
    while (true) {
        var$4 = $array.data;
        if ($i >= var$4.length)
            break;
        $result = $result + $rt_imul(var$4[$i], var$4[$i]) | 0;
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_Arrays_equals = ($a, $b) => {
    let $i, var$4, var$5;
    $i = 0;
    while (true) {
        var$4 = $a.data;
        if ($i >= var$4.length)
            break;
        var$5 = $b.data;
        if (var$4[$i] != var$5[$i])
            return 0;
        $i = $i + 1 | 0;
    }
    return 1;
},
csm_Arrays_columnEquals = ($A, $i, $B, $j, $sign) => {
    let $iRow, var$7, var$8;
    $iRow = 0;
    while (true) {
        var$7 = $A.data;
        if ($iRow >= var$7.length)
            break;
        var$8 = $B.data;
        if (var$7[$iRow].data[$i] != $rt_imul($sign, var$8[$iRow].data[$j]))
            return 0;
        $iRow = $iRow + 1 | 0;
    }
    return 1;
},
csm_NdSolve$PuzzleManipulation = $rt_classWithoutFields(),
csm_NdSolve$PuzzleManipulation_rot90index = ($n, $fromAxis, $toAxis, $index) => {
    return csm_NdSolve$Utils_coordsToIndex($n, csm_NdSolve$PuzzleManipulation_rot90coords($fromAxis, $toAxis, csm_NdSolve$Utils_indexToCoords($n, $index)));
},
csm_NdSolve$PuzzleManipulation_rot90coords = ($fromAxis, $toAxis, $coords) => {
    let var$4, $result;
    var$4 = $coords.data;
    $result = csm_Arrays_copy($coords);
    $coords = $result.data;
    $coords[$toAxis] = var$4[$fromAxis];
    $coords[$fromAxis] =  -var$4[$toAxis] | 0;
    return $result;
},
csm_NdSolve$PuzzleManipulation_rot90coordss = ($fromAxis, $toAxis, $coordss) => {
    let var$4, $result, var$6, $i;
    $coordss = $coordss.data;
    var$4 = $coordss.length;
    $result = $rt_createArray($rt_arraycls($rt_intcls), var$4);
    var$6 = $result.data;
    $i = 0;
    while ($i < var$4) {
        var$6[$i] = csm_NdSolve$PuzzleManipulation_rot90coords($fromAxis, $toAxis, $coordss[$i]);
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_NdSolve$PuzzleManipulation_rot90sCoords = ($rots, $coords) => {
    let $iRot, var$4;
    $iRot = 0;
    while (true) {
        var$4 = $rots.data;
        if ($iRot >= var$4.length)
            break;
        $coords = csm_NdSolve$PuzzleManipulation_rot90coords(var$4[$iRot].data[0], var$4[$iRot].data[1], $coords);
        $iRot = $iRot + 1 | 0;
    }
    return $coords;
},
csm_NdSolve$PuzzleManipulation_twist90coords = ($n, $twist, $coords) => {
    let var$4, var$5, var$6, var$7, var$8;
    $twist = $twist.data;
    var$4 = $coords.data;
    var$5 = $twist[0];
    var$6 = $twist[1];
    var$7 = $twist[2];
    var$8 = $twist[3];
    if (($twist[4] >> csm_NdSolve$Utils_clamp((($rt_imul( -var$6 | 0, var$4[var$5]) + $n | 0) - 1 | 0) / 2 | 0, 0, $n - 1 | 0) & 1) == 1)
        $coords = csm_NdSolve$PuzzleManipulation_rot90coords(var$7, var$8, $coords);
    return $coords;
},
csm_NdSolve$PuzzleManipulation_twist90sCoords = ($n, $twists, $coords) => {
    let $i, var$5;
    $i = 0;
    while (true) {
        var$5 = $twists.data;
        if ($i >= var$5.length)
            break;
        $coords = csm_NdSolve$PuzzleManipulation_twist90coords($n, var$5[$i], $coords);
        $i = $i + 1 | 0;
    }
    return $coords;
},
csm_NdSolve$PuzzleManipulation_twist90sCoordss = ($n, $twists, $coordss) => {
    let var$4, $result, var$6, $i;
    $coordss = $coordss.data;
    var$4 = $coordss.length;
    $result = $rt_createArray($rt_arraycls($rt_intcls), var$4);
    var$6 = $result.data;
    $i = 0;
    while ($i < var$4) {
        var$6[$i] = csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $twists, $coordss[$i]);
        $i = $i + 1 | 0;
    }
    return $result;
},
csm_NdSolve$PuzzleManipulation_twist90 = ($n, $d, $puz, $move) => {
    let var$5, var$6, var$7, var$8, var$9, var$10, var$11, var$12, var$13, var$14, var$15, var$16, var$17, var$18, var$19;
    $move = $move.data;
    var$5 = $move[0];
    var$6 = $move[1];
    var$7 = $move[2];
    var$8 = $move[3];
    var$9 = $move[4];
    if (var$6 == 1) {
        var$10 = 0;
        var$11 = 0;
        var$12 = $n - 1 | 0;
        while (var$11 < $n) {
            var$10 = var$10 | (var$9 >> (var$12 - var$11 | 0) & 1) << var$11;
            var$11 = var$11 + 1 | 0;
        }
        var$6 = (-1);
    } else
        var$10 = var$9;
    csm_NdSolve_access$000(var$6 == (-1) ? 1 : 0);
    csm_NdSolve_access$000(var$7 != var$8 ? 1 : 0);
    csm_NdSolve_access$000(var$5 != var$8 ? 1 : 0);
    csm_NdSolve_access$000(var$5 != var$7 ? 1 : 0);
    var$13 = null;
    var$12 = $n + 2 | 0;
    var$13 = csm_Arrays_repeat0(var$13, var$12, $d);
    var$14 = $rt_createIntArray($d);
    var$15 = var$14.data;
    $move = $rt_createIntArray($d);
    var$16 = $move.data;
    var$11 = csm_Arrays_intpow(var$12, $d);
    var$6 = 0;
    var$17 = $n - 1 | 0;
    var$18 = var$16.length;
    var$19 = var$12 - 1 | 0;
    while (var$6 < var$11) {
        csm_Arrays_unFlatIndex0(var$14, var$6, var$12, $d);
        if ((var$10 >> csm_NdSolve$Utils_clamp(var$15[var$5] - 1 | 0, 0, var$17) & 1) == 1) {
            var$9 = 0;
            while (var$9 < var$18) {
                var$16[var$9] = var$15[var$9];
                var$9 = var$9 + 1 | 0;
            }
            var$16[var$8] = var$15[var$7];
            var$16[var$7] = var$19 - var$15[var$8] | 0;
            csm_Arrays_set(var$13, $move, csm_Arrays_get($puz, var$14));
        } else
            csm_Arrays_set(var$13, var$14, csm_Arrays_get($puz, var$14));
        var$6 = var$6 + 1 | 0;
    }
    return var$13;
},
csm_NdSolve$PuzzleManipulation_superOptimizedTwist90s = ($n, $d, $puz, $moves) => {
    let var$5, $nIndices, $scratchPerm, $scratchIndex, var$9, $iIndex, $flatPuz, $moveToPermutationCycles, $iMove, var$14, var$15, var$16, $move, $key, $cycles, $faceAxis, $faceSign, $fromAxis, $toAxis, $slicesMask, $newMask, $i, $iIndex_0, $temp, $jIndex, $cyclesList, $i0, $i1, $i2, $i3, $iCycle, $o0, $o1, $o2, $o3, $outPuz;
    var$5 = $n + 2 | 0;
    $nIndices = csm_Arrays_intpow(var$5, $d);
    $scratchPerm = $rt_createIntArray($nIndices);
    $scratchIndex = $rt_createIntArray($d);
    var$9 = $rt_createArray(jl_Object, $nIndices).data;
    $iIndex = 0;
    while ($iIndex < $nIndices) {
        csm_Arrays_unFlatIndex0($scratchIndex, $iIndex, var$5, $d);
        var$9[$iIndex] = csm_Arrays_get($puz, $scratchIndex);
        $iIndex = $iIndex + 1 | 0;
    }
    $flatPuz = $scratchIndex.data;
    $scratchPerm = $scratchPerm.data;
    $moveToPermutationCycles = ju_HashMap__init_();
    $iMove = 0;
    var$14 = $n - 1 | 0;
    var$15 = $n + 1 | 0;
    var$16 = var$5 - 1 | 0;
    while (true) {
        $move = $moves.data;
        if ($iMove >= $move.length)
            break;
        $move = $move[$iMove].data;
        $puz = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($puz);
        jl_AbstractStringBuilder_append($puz, $rt_s(2));
        $puz = jl_StringBuilder_append0($puz, $move[0]);
        jl_AbstractStringBuilder_append($puz, $rt_s(64));
        $puz = jl_StringBuilder_append0($puz, $move[1]);
        jl_AbstractStringBuilder_append($puz, $rt_s(64));
        $puz = jl_StringBuilder_append0($puz, $move[2]);
        jl_AbstractStringBuilder_append($puz, $rt_s(64));
        $puz = jl_StringBuilder_append0($puz, $move[3]);
        jl_AbstractStringBuilder_append($puz, $rt_s(64));
        $key = jl_AbstractStringBuilder_toString(jl_StringBuilder_append0($puz, $move[4]));
        $cycles = ju_HashMap_get($moveToPermutationCycles, $key);
        if ($cycles === null) {
            $faceAxis = $move[0];
            $faceSign = $move[1];
            $fromAxis = $move[2];
            $toAxis = $move[3];
            $slicesMask = $move[4];
            if ($faceSign == 1) {
                $newMask = 0;
                $i = 0;
                while ($i < $n) {
                    $newMask = $newMask | ($slicesMask >> (var$14 - $i | 0) & 1) << $i;
                    $i = $i + 1 | 0;
                }
                $faceSign = (-1);
            } else
                $newMask = $slicesMask;
            csm_NdSolve_access$000($faceSign == (-1) ? 1 : 0);
            $iIndex_0 = 0;
            while ($iIndex_0 < $nIndices) {
                csm_Arrays_unFlatIndex0($scratchIndex, $iIndex_0, var$5, $d);
                $move = (csm_NdSolve$Utils_histogram(var$5, $scratchIndex)).data;
                if (($move[0] + $move[var$15] | 0) <= 1 && ($newMask >> csm_NdSolve$Utils_clamp($flatPuz[$faceAxis] - 1 | 0, 0, var$14) & 1) == 1) {
                    $temp = $flatPuz[$toAxis];
                    $flatPuz[$toAxis] = $flatPuz[$fromAxis];
                    $flatPuz[$fromAxis] = var$16 - $temp | 0;
                    $jIndex = 0;
                    $iIndex = 0;
                    while ($iIndex < $d) {
                        $jIndex = $rt_imul($jIndex, var$5) + $flatPuz[$iIndex] | 0;
                        $iIndex = $iIndex + 1 | 0;
                    }
                    $scratchPerm[$iIndex_0] = $jIndex;
                } else
                    $scratchPerm[$iIndex_0] = $iIndex_0;
                $iIndex_0 = $iIndex_0 + 1 | 0;
            }
            $cyclesList = ju_ArrayList__init_();
            $iIndex = 0;
            while ($iIndex < $nIndices) {
                $i0 = $scratchPerm[$iIndex];
                if ($i0 != $iIndex) {
                    $i1 = $scratchPerm[$i0];
                    $i2 = $scratchPerm[$i1];
                    $i3 = $scratchPerm[$i2];
                    csm_NdSolve_access$000($i0 == $scratchPerm[$i3] ? 1 : 0);
                    csm_NdSolve_access$000($i0 != $i1 ? 1 : 0);
                    csm_NdSolve_access$000($i0 != $i2 ? 1 : 0);
                    csm_NdSolve_access$000($i0 != $i3 ? 1 : 0);
                    csm_NdSolve_access$000($i1 != $i2 ? 1 : 0);
                    csm_NdSolve_access$000($i1 != $i3 ? 1 : 0);
                    csm_NdSolve_access$000($i2 != $i3 ? 1 : 0);
                    ju_ArrayList_add($cyclesList, $rt_createIntArrayFromData([$i0, $i1, $i2, $i3]));
                    $scratchPerm[$i0] = $i0;
                    $scratchPerm[$i1] = $i1;
                    $scratchPerm[$i2] = $i2;
                    $scratchPerm[$i3] = $i3;
                }
                $iIndex = $iIndex + 1 | 0;
            }
            $move = $rt_createIntMultiArray([8675309, 0]);
            $cycles = csm_Arrays_concat0(ju_AbstractCollection_toArray($cyclesList, $move));
            ju_HashMap_put($moveToPermutationCycles, $key, $cycles);
        }
        $iCycle = 0;
        while (true) {
            $move = $cycles.data;
            if ($iCycle >= $move.length)
                break;
            $iIndex = $iCycle + 1 | 0;
            $i0 = $move[$iCycle];
            $temp = $iIndex + 1 | 0;
            $i1 = $move[$iIndex];
            $iIndex = $temp + 1 | 0;
            $i2 = $move[$temp];
            $iCycle = $iIndex + 1 | 0;
            $i3 = $move[$iIndex];
            $o0 = var$9[$i0];
            $o1 = var$9[$i1];
            $o2 = var$9[$i2];
            $o3 = var$9[$i3];
            var$9[$i1] = $o0;
            var$9[$i2] = $o1;
            var$9[$i3] = $o2;
            var$9[$i0] = $o3;
        }
        $iMove = $iMove + 1 | 0;
    }
    $outPuz = csm_Arrays_repeat0(null, var$5, $d);
    $iIndex = 0;
    while ($iIndex < $nIndices) {
        csm_Arrays_set($outPuz, csm_Arrays_unFlatIndex($iIndex, var$5, $d), var$9[$iIndex]);
        $iIndex = $iIndex + 1 | 0;
    }
    return $outPuz;
},
csm_NdSolve$PuzzleManipulation_twist90s = ($n, $d, $puz, $movesList) => {
    let var$5;
    var$5 = $rt_createArray($rt_arraycls($rt_intcls), 0);
    return csm_NdSolve$PuzzleManipulation_superOptimizedTwist90s($n, $d, $puz, ju_AbstractCollection_toArray($movesList, var$5));
},
csm_NdSolve$PuzzleManipulation_reverseMove = $move => {
    let var$2, var$3;
    var$2 = $move.data;
    $move = $rt_createIntArray(5);
    var$3 = $move.data;
    var$3[0] = var$2[0];
    var$3[1] = var$2[1];
    var$3[2] = var$2[3];
    var$3[3] = var$2[2];
    var$3[4] = var$2[4];
    return $move;
},
csm_NdSolve$PuzzleManipulation_reverseMoves = $moves => {
    let var$2, $reversed, var$4, $i, var$6;
    $moves = $moves.data;
    var$2 = $moves.length;
    $reversed = $rt_createArray($rt_arraycls($rt_intcls), var$2);
    var$4 = $reversed.data;
    $i = 0;
    var$6 = var$2 - 1 | 0;
    while ($i < var$2) {
        var$4[$i] = csm_NdSolve$PuzzleManipulation_reverseMove($moves[var$6 - $i | 0]);
        $i = $i + 1 | 0;
    }
    return $reversed;
},
csm_NdSolve$PuzzleManipulation_makeTwist90 = ($faceAxis, $faceSign, $fromAxis, $fromSign, $toAxis, $toSign, $slicesMask) => {
    csm_NdSolve_access$000($faceSign != 1 && $faceSign != (-1) ? 0 : 1);
    csm_NdSolve_access$000($fromSign != 1 && $fromSign != (-1) ? 0 : 1);
    csm_NdSolve_access$000($toSign != 1 && $toSign != (-1) ? 0 : 1);
    csm_NdSolve_access$000($faceAxis != $fromAxis ? 1 : 0);
    csm_NdSolve_access$000($fromAxis != $toAxis ? 1 : 0);
    csm_NdSolve_access$000($toAxis != $faceAxis ? 1 : 0);
    if ($fromSign == $toSign)
        return $rt_createIntArrayFromData([$faceAxis, $faceSign, $fromAxis, $toAxis, $slicesMask]);
    return $rt_createIntArrayFromData([$faceAxis, $faceSign, $toAxis, $fromAxis, $slicesMask]);
},
csm_NdSolve$PuzzleManipulation_makeSoDoesntMoveFirstCubie = ($n, $d, $moves, $debugLevel) => {
    let var$5, var$6, var$7, var$8, var$9, var$10, $movesOut, $worldAxesInCubie0Space, var$13, $cubie0SpaceFaceAxis, var$15, $worldSignsInCubie0Space, $iMove, var$18, var$19, var$20, var$21, $move, $worldSpaceFaceAxis, $worldSpaceFaceSign, $worldSpaceFromAxis, $worldSpaceToAxis, $slicesMask, $cubie0SpaceFaceSign, $cubie0SpaceFromAxis, $cubie0SpaceFromSign, $cubie0SpaceToAxis, $cubie0SpaceToSign, $temp, $nIndices, $iIndex, $coords, $twistedCoordsInCubie0Space, $twistedCoordsInWorldSpace, $twistedCoordsInWorldSpaceMappedToCubie0Space,
    $iDim, $index;
    var$5 = $rt_compare($debugLevel, 1);
    if (var$5 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(75));
    var$6 = $rt_compare($debugLevel, 3);
    if (var$6 >= 0) {
        var$7 = jl_System_out();
        var$8 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$8);
        jl_AbstractStringBuilder_append(var$8, $rt_s(76));
        jl_AbstractStringBuilder_append(var$8, csm_Arrays_toString($moves));
        var$8 = jl_AbstractStringBuilder_toString(var$8);
        otcic_JsConsolePrintStream_println(var$7, var$8);
    }
    var$9 = $moves.data;
    var$10 = var$9.length;
    $movesOut = $rt_createArray($rt_arraycls($rt_intcls), var$10);
    $worldAxesInCubie0Space = $rt_createIntArray($d);
    var$13 = $worldAxesInCubie0Space.data;
    $cubie0SpaceFaceAxis = 0;
    while ($cubie0SpaceFaceAxis < $d) {
        var$13[$cubie0SpaceFaceAxis] = $cubie0SpaceFaceAxis;
        $cubie0SpaceFaceAxis = $cubie0SpaceFaceAxis + 1 | 0;
    }
    var$15 = $movesOut.data;
    $worldSignsInCubie0Space = csm_Arrays_repeat(1, $d);
    $iMove = 0;
    var$18 = $rt_compare($debugLevel, 5);
    var$19 = $n + 2 | 0;
    var$20 = $n - 1 | 0;
    while ($iMove < var$10) {
        var$21 = $worldSignsInCubie0Space.data;
        $move = var$9[$iMove].data;
        $worldSpaceFaceAxis = $move[0];
        $worldSpaceFaceSign = $move[1];
        $worldSpaceFromAxis = $move[2];
        $worldSpaceToAxis = $move[3];
        $slicesMask = $move[4];
        $cubie0SpaceFaceAxis = var$13[$worldSpaceFaceAxis];
        $cubie0SpaceFaceSign = $rt_imul($worldSpaceFaceSign, var$21[$worldSpaceFaceAxis]);
        $cubie0SpaceFromAxis = var$13[$worldSpaceFromAxis];
        $cubie0SpaceFromSign = 1 * var$21[$worldSpaceFromAxis] | 0;
        $cubie0SpaceToAxis = var$13[$worldSpaceToAxis];
        $cubie0SpaceToSign = 1 * var$21[$worldSpaceToAxis] | 0;
        if (($slicesMask >> ($cubie0SpaceFaceSign == (-1) ? 0 : var$20) & 1) == 1) {
            if (var$18 >= 0)
                otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(77));
            $debugLevel = $slicesMask ^ (-1);
            $slicesMask = 0;
            $worldSpaceFaceAxis = 0;
            while ($worldSpaceFaceAxis < $n) {
                $slicesMask = $slicesMask | ($debugLevel >> $worldSpaceFaceAxis & 1) << (var$20 - $worldSpaceFaceAxis | 0);
                $worldSpaceFaceAxis = $worldSpaceFaceAxis + 1 | 0;
            }
            $cubie0SpaceFaceSign = $cubie0SpaceFaceSign * (-1) | 0;
            $cubie0SpaceToSign = $cubie0SpaceToSign * (-1) | 0;
            $temp = var$13[$worldSpaceToAxis];
            var$13[$worldSpaceToAxis] = var$13[$worldSpaceFromAxis];
            var$13[$worldSpaceFromAxis] = $temp;
            $temp = var$21[$worldSpaceToAxis];
            var$21[$worldSpaceToAxis] = var$21[$worldSpaceFromAxis];
            var$21[$worldSpaceFromAxis] =  -$temp | 0;
        } else if (var$18 >= 0)
            otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(78));
        a: {
            var$15[$iMove] = csm_NdSolve$PuzzleManipulation_makeTwist90($cubie0SpaceFaceAxis, $cubie0SpaceFaceSign, $cubie0SpaceFromAxis, $cubie0SpaceFromSign, $cubie0SpaceToAxis, $cubie0SpaceToSign, $slicesMask);
            if (var$18 >= 0) {
                var$8 = jl_System_out();
                var$7 = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_(var$7);
                jl_AbstractStringBuilder_append(var$7, $rt_s(79));
                var$7 = jl_AbstractStringBuilder_toString(jl_StringBuilder_append0(var$7, $iMove));
                otcic_JsConsolePrintStream_println(var$8, var$7);
                var$8 = jl_System_out();
                var$7 = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_(var$7);
                jl_AbstractStringBuilder_append(var$7, $rt_s(80));
                $worldSpaceFaceAxis = $iMove + 1 | 0;
                jl_AbstractStringBuilder_append(var$7, csm_Arrays_toString(csm_Arrays_subArray($moves, 0, $worldSpaceFaceAxis)));
                var$7 = jl_AbstractStringBuilder_toString(var$7);
                otcic_JsConsolePrintStream_println(var$8, var$7);
                var$8 = jl_System_out();
                var$7 = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_(var$7);
                jl_AbstractStringBuilder_append(var$7, $rt_s(81));
                jl_AbstractStringBuilder_append(var$7, csm_Arrays_toString(csm_Arrays_subArray($movesOut, 0, $worldSpaceFaceAxis)));
                var$7 = jl_AbstractStringBuilder_toString(var$7);
                otcic_JsConsolePrintStream_println(var$8, var$7);
                var$8 = jl_System_out();
                var$7 = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_(var$7);
                jl_AbstractStringBuilder_append(var$7, $rt_s(82));
                jl_AbstractStringBuilder_append(var$7, csm_Arrays_toString($worldAxesInCubie0Space));
                var$7 = jl_AbstractStringBuilder_toString(var$7);
                otcic_JsConsolePrintStream_println(var$8, var$7);
                var$8 = jl_System_out();
                var$7 = new jl_StringBuilder;
                jl_AbstractStringBuilder__init_(var$7);
                jl_AbstractStringBuilder_append(var$7, $rt_s(83));
                jl_AbstractStringBuilder_append(var$7, csm_Arrays_toString($worldSignsInCubie0Space));
                var$7 = jl_AbstractStringBuilder_toString(var$7);
                otcic_JsConsolePrintStream_println(var$8, var$7);
                $nIndices = csm_Arrays_intpow(var$19, $d);
                $iIndex = 0;
                while (true) {
                    if ($iIndex >= $nIndices)
                        break a;
                    $coords = csm_NdSolve$Utils_indexToCoords($n, csm_Arrays_unFlatIndex($iIndex, var$19, $d));
                    $twistedCoordsInCubie0Space = csm_NdSolve$PuzzleManipulation_twist90sCoords($n, csm_Arrays_subArray($movesOut, 0, $worldSpaceFaceAxis), $coords);
                    $twistedCoordsInWorldSpace = csm_NdSolve$PuzzleManipulation_twist90sCoords($n, csm_Arrays_subArray($moves, 0, $worldSpaceFaceAxis), $coords);
                    var$8 = jl_System_out();
                    var$7 = new jl_StringBuilder;
                    jl_AbstractStringBuilder__init_(var$7);
                    jl_AbstractStringBuilder_append(var$7, $rt_s(84));
                    jl_AbstractStringBuilder_append(var$7, csm_Arrays_toString($coords));
                    jl_AbstractStringBuilder_append(var$7, $rt_s(85));
                    jl_AbstractStringBuilder_append(var$7, csm_Arrays_toString($twistedCoordsInCubie0Space));
                    jl_AbstractStringBuilder_append(var$7, $rt_s(86));
                    var$7 = jl_StringBuilder_toString(jl_StringBuilder_append(var$7, csm_Arrays_toString($twistedCoordsInWorldSpace)));
                    otcic_JsConsolePrintStream_println(var$8, var$7);
                    $twistedCoordsInWorldSpaceMappedToCubie0Space = csm_Arrays_repeat((-999), $d);
                    $iDim = 0;
                    while ($iDim < $d) {
                        $index = $twistedCoordsInWorldSpaceMappedToCubie0Space.data;
                        $move = $twistedCoordsInWorldSpace.data;
                        $index[var$13[$iDim]] = $rt_imul($move[$iDim], var$21[$iDim]);
                        $iDim = $iDim + 1 | 0;
                    }
                    var$8 = jl_System_out();
                    var$7 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(87)), csm_Arrays_toString($twistedCoordsInWorldSpaceMappedToCubie0Space)));
                    otcic_JsConsolePrintStream_println(var$8, var$7);
                    csm_NdSolve_access$000(csm_Arrays_equals($twistedCoordsInCubie0Space, $twistedCoordsInWorldSpaceMappedToCubie0Space));
                    $iIndex = $iIndex + 1 | 0;
                }
            }
        }
        $iMove = $iMove + 1 | 0;
    }
    if (var$6 >= 0) {
        var$8 = jl_System_out();
        var$7 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(88)), csm_Arrays_toString($movesOut)));
        otcic_JsConsolePrintStream_println(var$8, var$7);
    }
    if (var$5 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(89));
    return $movesOut;
},
csm_NdSolve$PuzzleManipulation_access$300 = ($x0, $x1, $x2) => {
    let var$4, var$5, var$6, var$7;
    var$4 = 0;
    var$5 = 0;
    var$6 = $x0 + 1 | 0;
    while (var$5 < $x1) {
        var$7 = $x2.data;
        if (!(var$7[var$5] && var$7[var$5] != var$6))
            var$4 = var$4 + 1 | 0;
        var$5 = var$5 + 1 | 0;
    }
    return var$4 == 1 ? 1 : 0;
},
jl_VirtualMachineError = $rt_classWithoutFields(jl_Error),
jl_OutOfMemoryError = $rt_classWithoutFields(jl_VirtualMachineError),
csm_NdSolve$SolveStuff = $rt_classWithoutFields(),
csm_NdSolve$SolveStuff_solve = ($n, $d, $puz, $whichToPosition, $whichToOrient, $progressWriter, $debugLevel) => {
    let var$8, var$9, $time0, $puzzleIndices, $solution, $time2, $k, var$15, var$16, $doOrient, $doPosition, $moreMoves, var$20, $time2_0, var$22;
    var$8 = $rt_compare($debugLevel, 1);
    if (var$8 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(90));
    var$9 = $progressWriter !== null ? ji_PrintWriter__init_($progressWriter, 1) : $progressWriter;
    $time0 = jl_System_currentTimeMillis();
    csm_NdSolve_access$000(!($whichToOrient & ($whichToPosition ^ (-1))) ? 1 : 0);
    $puzzleIndices = csm_NdSolve$SolveStuff_figureOutWhereIndicesWantToBe($n, $d, $puz);
    $solution = ju_ArrayList__init_();
    if (csm_NdSolve$SolveStuff_puzzleStateIsOdd($n, $d, $puzzleIndices)) {
        if (var$9 !== null)
            ji_PrintWriter_print(var$9, $rt_s(91));
        ju_ArrayList_add($solution, $rt_createIntArrayFromData([0, 1, 1, 2, 1]));
        $puzzleIndices = csm_NdSolve$PuzzleManipulation_twist90s($n, $d, $puzzleIndices, $solution);
    } else if (var$9 !== null)
        ji_PrintWriter_print(var$9, $rt_s(92));
    if (var$9 !== null) {
        $time2 = jl_System_currentTimeMillis();
        ji_PrintWriter_println(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append1(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(93)), Long_toNumber(Long_asIntN(64, $time2 - $time0)) / 1000.0), $rt_s(94))));
    } else
        $time2 = $time0;
    $k = 2;
    var$15 = $rt_compare($n, 3);
    while (true) {
        var$16 = $rt_compare($k, $d);
        if (var$16 > 0)
            break;
        if (!(var$15 < 0 && var$16 < 0)) {
            var$16 = 1 << $k;
            if ($whichToPosition & var$16 ? 1 : 0) {
                $doOrient = $whichToOrient & var$16 ? 1 : 0;
                $doPosition = $k - 1 | 0;
                csm_NdSolve_access$000(csm_NdSolve$SolveStuff_is_positioned_up_to($whichToPosition, $doPosition, $n, $d, $puzzleIndices, $debugLevel));
                csm_NdSolve_access$000(csm_NdSolve$SolveStuff_is_oriented_up_to($whichToOrient, $doPosition, $n, $d, $puzzleIndices, $debugLevel));
                if (var$9 !== null) {
                    ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(95)), $k), $rt_s(96))));
                    ji_PrintWriter_flush(var$9);
                }
                $moreMoves = csm_NdSolve$SolveStuff_position_ksticker_cubies($k, $n, $d, $puzzleIndices, $debugLevel);
                var$20 = $solution;
                ju_AbstractCollection_addAll(var$20, $moreMoves);
                if (var$9 !== null) {
                    ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(97)), ju_ArrayList_size($moreMoves)), $rt_s(98)), ju_ArrayList_size($solution)), $rt_s(99))));
                    $time2_0 = jl_System_currentTimeMillis();
                    ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append1(jl_StringBuilder_append(jl_StringBuilder_append1(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(100)), Long_toNumber(Long_asIntN(64, $time2_0 - $time2)) / 1000.0), $rt_s(98)), Long_toNumber(Long_asIntN(64, $time2_0 - $time0)) / 1000.0), $rt_s(94))));
                    ji_PrintWriter_println0(var$9);
                } else
                    $time2_0 = $time2;
                if (var$9 !== null) {
                    ji_PrintWriter_print(var$9, $rt_s(101));
                    ji_PrintWriter_flush(var$9);
                }
                $puzzleIndices = csm_NdSolve$PuzzleManipulation_twist90s($n, $d, $puzzleIndices, $moreMoves);
                if (var$9 !== null) {
                    ji_PrintWriter_print(var$9, $rt_s(102));
                    $time2 = jl_System_currentTimeMillis();
                    ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append1(jl_StringBuilder_append(jl_StringBuilder_append1(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(103)), Long_toNumber(Long_asIntN(64, $time2 - $time2_0)) / 1000.0), $rt_s(98)), Long_toNumber(Long_asIntN(64, $time2 - $time0)) / 1000.0), $rt_s(94))));
                    ji_PrintWriter_println0(var$9);
                } else
                    $time2 = $time2_0;
                csm_NdSolve_access$000(csm_NdSolve$SolveStuff_is_positioned_up_to($whichToPosition, $k, $n, $d, $puzzleIndices, $debugLevel));
                csm_NdSolve_access$000(csm_NdSolve$SolveStuff_is_oriented_up_to($whichToOrient, $doPosition, $n, $d, $puzzleIndices, $debugLevel));
                if ($doOrient) {
                    if (var$9 !== null) {
                        ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(104)), $k), $rt_s(96))));
                        ji_PrintWriter_flush(var$9);
                    }
                    $moreMoves = csm_NdSolve$SolveStuff_orient_ksticker_cubies($k, $n, $d, $puzzleIndices, $debugLevel);
                    ju_AbstractCollection_addAll(var$20, $moreMoves);
                    if (var$9 !== null) {
                        ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(105)), ju_ArrayList_size($moreMoves)), $rt_s(98)), ju_ArrayList_size($solution)), $rt_s(99))));
                        $time2_0 = jl_System_currentTimeMillis();
                        ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append1(jl_StringBuilder_append(jl_StringBuilder_append1(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(100)), Long_toNumber(Long_asIntN(64, $time2_0 - $time2)) / 1000.0), $rt_s(98)), Long_toNumber(Long_asIntN(64, $time2_0 - $time0)) / 1000.0), $rt_s(94))));
                        ji_PrintWriter_println0(var$9);
                    } else
                        $time2_0 = $time2;
                    if (var$9 !== null) {
                        ji_PrintWriter_print(var$9, $rt_s(101));
                        ji_PrintWriter_flush(var$9);
                    }
                    $puzzleIndices = csm_NdSolve$PuzzleManipulation_twist90s($n, $d, $puzzleIndices, $moreMoves);
                    if (var$9 !== null) {
                        ji_PrintWriter_print(var$9, $rt_s(102));
                        $time2 = jl_System_currentTimeMillis();
                        ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append1(jl_StringBuilder_append(jl_StringBuilder_append1(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(103)), Long_toNumber(Long_asIntN(64, $time2 - $time2_0)) / 1000.0), $rt_s(98)), Long_toNumber(Long_asIntN(64, $time2 - $time0)) / 1000.0), $rt_s(94))));
                        ji_PrintWriter_println0(var$9);
                    } else
                        $time2 = $time2_0;
                } else if (var$9 !== null)
                    ji_PrintWriter_println(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(104)), $k), $rt_s(106))));
                csm_NdSolve_access$000(csm_NdSolve$SolveStuff_is_positioned_up_to($whichToPosition, $k, $n, $d, $puzzleIndices, $debugLevel));
                csm_NdSolve_access$000(csm_NdSolve$SolveStuff_is_oriented_up_to($whichToOrient, $k, $n, $d, $puzzleIndices, $debugLevel));
            } else if (var$9 !== null) {
                ji_PrintWriter_println(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(95)), $k), $rt_s(106))));
                ji_PrintWriter_println(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(104)), $k), $rt_s(106))));
            }
        }
        $k = $k + 1 | 0;
    }
    csm_NdSolve_access$000(csm_NdSolve$SolveStuff_is_positioned_up_to($whichToPosition, $d, $n, $d, $puzzleIndices, $debugLevel));
    csm_NdSolve_access$000(csm_NdSolve$SolveStuff_is_oriented_up_to($whichToOrient, $d, $n, $d, $puzzleIndices, $debugLevel));
    if ($debugLevel >= 2) {
        $puz = jl_System_out();
        $progressWriter = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(107)), csm_Arrays_toString($solution)));
        otcic_JsConsolePrintStream_println($puz, $progressWriter);
    }
    if (var$8 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(108));
    var$22 = $rt_createIntMultiArray([846372622, 0]);
    return ju_AbstractCollection_toArray($solution, var$22);
},
csm_NdSolve$SolveStuff_figureOutWhereIndicesWantToBe = ($n, $d, $puz) => {
    let $colors, $letterToFaceCenterCubieCoords, $iDim, var$7, $iIndex, $stickerCoords, $cubieCoords, $sign, $contribution, $index, $letter, $iIndex_0, $iIndex_1, $whereStickerWantsToBe, $nIndices, var$19, $iIndex_2, $letter_0, $answer, $cubieCenterIndex, $whereCubieCenterWantsToBe, $coords, $inverse, $target;
    $colors = csm_NdSolve$PuzzleIO_getSignedAxisColors($n, $d, $puz);
    $letterToFaceCenterCubieCoords = ju_HashMap__init_();
    $iDim = 0;
    var$7 = $n + 1 | 0;
    $iIndex = $n - 1 | 0;
    while ($iDim < $d) {
        $stickerCoords = csm_Arrays_repeat(0, $d);
        $cubieCoords = csm_Arrays_repeat(0, $d);
        $sign = (-1);
        while ($sign <= 1) {
            a: {
                $contribution = $colors.data;
                $index = $cubieCoords.data;
                $stickerCoords.data[$iDim] = $rt_imul($sign, var$7);
                $index[$iDim] = $rt_imul($sign, $iIndex);
                $letter = jl_Character__init_($contribution[$iDim].data[($sign + 1 | 0) / 2 | 0]);
                $iIndex_0 = $letter.$value;
                switch ($iIndex_0) {
                    case 9:
                    case 10:
                    case 11:
                    case 12:
                    case 13:
                    case 28:
                    case 29:
                    case 30:
                    case 31:
                        break;
                    case 160:
                    case 8199:
                    case 8239:
                        $iIndex_1 = 0;
                        break a;
                    default:
                        $iIndex_1 = $iIndex_0 > 0 && $iIndex_0 <= 65535 ? 1 : 0;
                        b: {
                            if ($iIndex_1) {
                                $iIndex_1 = $iIndex_0 & 65535;
                                if (!jl_Character_isHighSurrogate($iIndex_1) && !jl_Character_isLowSurrogate($iIndex_1) ? 0 : 1) {
                                    $iIndex_1 = 19;
                                    break b;
                                }
                            }
                            if (jl_Character_classMapping === null) {
                                if (jl_Character_$$metadata$$4 === null)
                                    jl_Character_$$metadata$$4 = jl_Character_obtainClasses$$create();
                                jl_Character_classMapping = otciu_UnicodeHelper_extractRle((jl_Character_$$metadata$$4.value !== null ? $rt_str(jl_Character_$$metadata$$4.value) : null));
                            }
                            $whereStickerWantsToBe = jl_Character_classMapping.data;
                            $nIndices = 0;
                            var$19 = $whereStickerWantsToBe.length - 1 | 0;
                            while ($nIndices <= var$19) {
                                $iIndex_2 = ($nIndices + var$19 | 0) / 2 | 0;
                                $letter_0 = $whereStickerWantsToBe[$iIndex_2];
                                if ($iIndex_0 < $letter_0.$end1) {
                                    var$19 = $letter_0.$start3;
                                    if ($iIndex_0 >= var$19) {
                                        $iIndex_1 = $letter_0.$data0.data[$iIndex_0 - var$19 | 0];
                                        break b;
                                    }
                                    var$19 = $iIndex_2 - 1 | 0;
                                } else
                                    $nIndices = $iIndex_2 + 1 | 0;
                            }
                            $iIndex_1 = 0;
                        }
                        c: {
                            switch ($iIndex_1) {
                                case 12:
                                case 13:
                                case 14:
                                    break;
                                default:
                                    $iIndex_1 = 0;
                                    break c;
                            }
                            $iIndex_1 = 1;
                        }
                        break a;
                }
                $iIndex_1 = 1;
            }
            csm_NdSolve_access$000(!$iIndex_1 ? 1 : 0);
            csm_NdSolve_access$000(!ju_HashMap_containsKey($letterToFaceCenterCubieCoords, $letter) ? 1 : 0);
            ju_HashMap_put($letterToFaceCenterCubieCoords, $letter, csm_Arrays_copy($stickerCoords));
            $sign = $sign + 2 | 0;
        }
        $iDim = $iDim + 1 | 0;
    }
    $iDim = $n + 2 | 0;
    $nIndices = csm_Arrays_intpow($iDim, $d);
    $answer = csm_Arrays_repeat0(null, $iDim, $d);
    $iIndex_0 = 0;
    while ($iIndex_0 < $nIndices) {
        csm_Arrays_set($answer, csm_Arrays_unFlatIndex($iIndex_0, $iDim, $d), csm_Arrays_repeat(0, $d));
        $iIndex_0 = $iIndex_0 + 1 | 0;
    }
    $iIndex_2 = 0;
    $iIndex_0 =  -$iIndex | 0;
    while ($iIndex_2 < $nIndices) {
        $index = csm_Arrays_unFlatIndex($iIndex_2, $iDim, $d);
        $letter_0 = csm_Arrays_get($puz, $index);
        if ($letter_0.$value != 32) {
            csm_NdSolve_access$000(ju_HashMap_containsKey($letterToFaceCenterCubieCoords, $letter_0));
            $contribution = ju_HashMap_get($letterToFaceCenterCubieCoords, $letter_0);
            $cubieCenterIndex = csm_Arrays_clamp($index, 1, $n);
            csm_Arrays_set($answer, $cubieCenterIndex, csm_Arrays_clamp(csm_Arrays_plus(csm_Arrays_get($answer, $cubieCenterIndex), $contribution), $iIndex_0, $iIndex));
        }
        $iIndex_2 = $iIndex_2 + 1 | 0;
    }
    $iIndex = 0;
    while ($iIndex < $nIndices) {
        $index = csm_Arrays_unFlatIndex($iIndex, $iDim, $d);
        $letter_0 = csm_Arrays_get($puz, $index);
        if ($letter_0.$value != 32) {
            $whereCubieCenterWantsToBe = csm_Arrays_get($answer, csm_Arrays_clamp($index, 1, $n));
            $contribution = ju_HashMap_get($letterToFaceCenterCubieCoords, $letter_0);
            csm_Arrays_set($answer, $index, csm_Arrays_plus($whereCubieCenterWantsToBe, csm_Arrays_clamp(csm_Arrays_plus($contribution, $contribution), (-2), 2)));
        }
        $iIndex = $iIndex + 1 | 0;
    }
    $iIndex = 0;
    while ($iIndex < $nIndices) {
        $index = csm_Arrays_unFlatIndex($iIndex, $iDim, $d);
        $whereStickerWantsToBe = (csm_NdSolve$Utils_histogram($iDim, $index)).data;
        $coords = csm_Arrays_get($answer, $index);
        if (($whereStickerWantsToBe[0] + $whereStickerWantsToBe[var$7] | 0) > 1) {
            $iIndex_0 = 0;
            d: {
                while (true) {
                    $whereStickerWantsToBe = $coords.data;
                    if ($iIndex_0 >= $whereStickerWantsToBe.length)
                        break;
                    if ($whereStickerWantsToBe[$iIndex_0]) {
                        $iIndex_1 = 0;
                        break d;
                    }
                    $iIndex_0 = $iIndex_0 + 1 | 0;
                }
                $iIndex_1 = 1;
            }
            csm_NdSolve_access$000($iIndex_1);
            csm_Arrays_set($answer, $index, null);
        } else
            csm_Arrays_set($answer, $index, csm_NdSolve$Utils_coordsToIndex($n, $coords));
        $iIndex = $iIndex + 1 | 0;
    }
    $inverse = csm_Arrays_repeat0(null, $iDim, $d);
    $iIndex_1 = 0;
    while ($iIndex_1 < $nIndices) {
        $index = csm_Arrays_unFlatIndex($iIndex_1, $iDim, $d);
        $target = csm_Arrays_get($answer, $index);
        if ($target !== null) {
            csm_NdSolve_access$000(csm_Arrays_equals($target, csm_Arrays_clamp($target, 0, var$7)));
            $whereStickerWantsToBe = (csm_NdSolve$Utils_histogram($iDim, $target)).data;
            csm_NdSolve_access$000(($whereStickerWantsToBe[0] + $whereStickerWantsToBe[var$7] | 0) <= 1 ? 1 : 0);
            csm_NdSolve_access$000(csm_Arrays_get($inverse, $target) === null ? 1 : 0);
            csm_Arrays_set($inverse, $target, $index);
        }
        $iIndex_1 = $iIndex_1 + 1 | 0;
    }
    return $answer;
},
csm_NdSolve$SolveStuff_position_ksticker_cubies = ($k, $n, $d, $puzzleIndices, $debugLevel) => {
    let var$6, $other, $solution, $cycles, $jCycle, $scratch, $nIndices, $iIndex, $iCycle, $index, $cycle, $isKStickerCubieCenter, $tricycles, var$19, $i, $hist, var$22;
    var$6 = $rt_compare($debugLevel, 1);
    if (var$6 >= 0) {
        $other = jl_System_out();
        $solution = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($solution);
        jl_AbstractStringBuilder_append($solution, $rt_s(109));
        $solution = jl_StringBuilder_append0($solution, $k);
        jl_AbstractStringBuilder_append($solution, $rt_s(110));
        $solution = jl_AbstractStringBuilder_toString($solution);
        otcic_JsConsolePrintStream_println($other, $solution);
    }
    $cycles = $rt_createArray($rt_arraycls($rt_arraycls($rt_intcls)), 0);
    $solution = new jl_Object;
    $jCycle = $n + 2 | 0;
    $scratch = csm_Arrays_repeat0($solution, $jCycle, $d);
    $nIndices = csm_Arrays_intpow($jCycle, $d);
    $iIndex = 0;
    $iCycle = $n + 1 | 0;
    while ($iIndex < $nIndices) {
        $index = csm_Arrays_unFlatIndex($iIndex, $jCycle, $d);
        $cycle = (csm_NdSolve$Utils_histogram($jCycle, $index)).data;
        if (!$cycle[0] && !$cycle[$iCycle] && ($cycle[1] + $cycle[$n] | 0) == $k ? 1 : 0) {
            $cycle = $rt_createArray($rt_arraycls($rt_intcls), 0);
            while (csm_Arrays_get($scratch, $index) !== null) {
                $cycle = csm_Arrays_append($cycle, $index);
                csm_Arrays_set($scratch, $index, null);
                $index = csm_Arrays_get($puzzleIndices, $index);
            }
            if ($cycle.data.length > 1)
                $cycles = csm_Arrays_append0($cycles, $cycle);
        }
        $iIndex = $iIndex + 1 | 0;
    }
    $isKStickerCubieCenter = $rt_compare($debugLevel, 2);
    if ($isKStickerCubieCenter >= 0) {
        $solution = jl_System_out();
        $puzzleIndices = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($puzzleIndices);
        jl_AbstractStringBuilder_append($puzzleIndices, $rt_s(111));
        jl_AbstractStringBuilder_append($puzzleIndices, csm_Arrays_toString($cycles));
        $puzzleIndices = jl_AbstractStringBuilder_toString($puzzleIndices);
        otcic_JsConsolePrintStream_println($solution, $puzzleIndices);
    }
    $tricycles = $rt_createArray($rt_arraycls($rt_arraycls($rt_intcls)), 0);
    $iCycle = 0;
    while (true) {
        var$19 = $cycles.data;
        $iIndex = var$19.length;
        if ($iCycle >= $iIndex)
            break;
        $cycle = var$19[$iCycle];
        if ($cycle !== null)
            while (true) {
                $index = $cycle.data;
                $i = $index.length;
                if ($i == 1)
                    break;
                if ($i == 2) {
                    $other = null;
                    $jCycle = $iCycle + 1 | 0;
                    a: {
                        while ($jCycle < $iIndex) {
                            if (var$19[$jCycle] !== null && !(var$19[$jCycle].data.length % 2 | 0)) {
                                $hist = var$19[$jCycle];
                                var$19[$jCycle] = null;
                                break a;
                            }
                            $jCycle = $jCycle + 1 | 0;
                        }
                        $hist = $other;
                    }
                    $i = $hist !== null ? 1 : 0;
                    var$22 = $hist.data;
                    csm_NdSolve_access$000($i);
                    $tricycles = csm_Arrays_append0($tricycles, csm_Arrays_append($cycle, var$22[0]));
                    $cycle = csm_Arrays_insert($hist, 1, $index[0]);
                    continue;
                }
                $tricycles = csm_Arrays_append0($tricycles, csm_Arrays_subArray($cycle, 0, 3));
                $cycle = csm_Arrays_deleteRange($cycle, 1, 2);
            }
        $iCycle = $iCycle + 1 | 0;
    }
    if ($isKStickerCubieCenter >= 0) {
        $puzzleIndices = jl_System_out();
        $solution = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($solution);
        jl_AbstractStringBuilder_append($solution, $rt_s(112));
        jl_AbstractStringBuilder_append($solution, csm_Arrays_toString($tricycles));
        $solution = jl_AbstractStringBuilder_toString($solution);
        otcic_JsConsolePrintStream_println($puzzleIndices, $solution);
    }
    $solution = ju_ArrayList__init_();
    $i = 0;
    $nIndices = $rt_compare($debugLevel, 3);
    while (true) {
        $cycle = $tricycles.data;
        if ($i >= $cycle.length)
            break;
        $cycle = $cycle[$i];
        if ($isKStickerCubieCenter >= 0) {
            $puzzleIndices = jl_System_out();
            $other = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_($other);
            jl_AbstractStringBuilder_append($other, $rt_s(113));
            $other = jl_StringBuilder_append0($other, $k);
            jl_AbstractStringBuilder_append($other, $rt_s(110));
            $other = jl_AbstractStringBuilder_toString($other);
            otcic_JsConsolePrintStream_println($puzzleIndices, $other);
        }
        $cycle = (csm_NdSolve$SolveStuff_take_tricycle_to_L_of_ksticker_cubies_INDICES($k, $n, $d, $cycle, $debugLevel)).data;
        $index = $cycle[0];
        $cycle = $cycle[1];
        $hist = csm_NdSolve$PuzzleManipulation_reverseMoves($index);
        $cycle = csm_Arrays_concat3($index, csm_NdSolve$SolveStuff_cycle_L_of_ksticker_cubies_INDICES($k, $n, $d, $cycle, $debugLevel), $hist);
        if ($nIndices >= 0) {
            $puzzleIndices = jl_System_out();
            $other = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_($other);
            jl_AbstractStringBuilder_append($other, $rt_s(114));
            jl_AbstractStringBuilder_append($other, csm_Arrays_toString($cycle));
            $other = jl_AbstractStringBuilder_toString($other);
            otcic_JsConsolePrintStream_println($puzzleIndices, $other);
        }
        if ($isKStickerCubieCenter >= 0) {
            $scratch = jl_System_out();
            $puzzleIndices = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_($puzzleIndices);
            jl_AbstractStringBuilder_append($puzzleIndices, $rt_s(115));
            $puzzleIndices = jl_StringBuilder_append0($puzzleIndices, $k);
            jl_AbstractStringBuilder_append($puzzleIndices, $rt_s(110));
            $other = jl_AbstractStringBuilder_toString($puzzleIndices);
            otcic_JsConsolePrintStream_println($scratch, $other);
        }
        csm_Arrays_addAll($solution, $cycle);
        $i = $i + 1 | 0;
    }
    if ($isKStickerCubieCenter >= 0) {
        $puzzleIndices = jl_System_out();
        $other = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($other);
        jl_AbstractStringBuilder_append($other, $rt_s(116));
        jl_AbstractStringBuilder_append($other, csm_Arrays_toString($solution));
        $other = jl_AbstractStringBuilder_toString($other);
        otcic_JsConsolePrintStream_println($puzzleIndices, $other);
    }
    if (var$6 >= 0) {
        $puzzleIndices = jl_System_out();
        $other = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_($other);
        jl_AbstractStringBuilder_append($other, $rt_s(117));
        $other = jl_StringBuilder_append0($other, $k);
        jl_AbstractStringBuilder_append($other, $rt_s(110));
        $other = jl_AbstractStringBuilder_toString($other);
        otcic_JsConsolePrintStream_println($puzzleIndices, $other);
    }
    return $solution;
},
csm_NdSolve$SolveStuff_cycle_L_of_ksticker_cubies_INDICES = ($k, $n, $d, $Lcycle, $debugLevel) => {
    let var$6, var$7, var$8, var$9, $C, $A, $B, $ABfaceAxis, $ABfaceCenter, $ABfaceSign, $BCfaceCenter, $BCfaceAxis, $BCfaceSign, $AB, $BC, $solution;
    var$6 = $rt_compare($debugLevel, 2);
    if (var$6 >= 0) {
        var$7 = jl_System_out();
        var$8 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$8);
        jl_AbstractStringBuilder_append(var$8, $rt_s(118));
        var$8 = jl_StringBuilder_append0(var$8, $k);
        jl_AbstractStringBuilder_append(var$8, $rt_s(110));
        var$8 = jl_AbstractStringBuilder_toString(var$8);
        otcic_JsConsolePrintStream_println(var$7, var$8);
    }
    var$9 = $rt_compare($debugLevel, 3);
    if (var$9 >= 0) {
        var$7 = jl_System_out();
        var$8 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$8);
        jl_AbstractStringBuilder_append(var$8, $rt_s(119));
        jl_AbstractStringBuilder_append(var$8, csm_Arrays_toString($Lcycle));
        var$8 = jl_AbstractStringBuilder_toString(var$8);
        otcic_JsConsolePrintStream_println(var$7, var$8);
    }
    $C = $Lcycle.data;
    $A = csm_NdSolve$Utils_indexToCoords($n, $C[0]);
    $B = csm_NdSolve$Utils_indexToCoords($n, $C[1]);
    $C = $C.length != 2 ? csm_NdSolve$Utils_indexToCoords($n, $C[2]) : null;
    csm_NdSolve_access$000(csm_Arrays_normSqrd($A) == csm_Arrays_normSqrd($B) ? 1 : 0);
    csm_NdSolve_access$000(csm_Arrays_normSqrd($B) == csm_Arrays_normSqrd($C) ? 1 : 0);
    $ABfaceAxis = $rt_compare($k, 2);
    csm_NdSolve_access$000($ABfaceAxis >= 0 ? 1 : 0);
    if (!$ABfaceAxis) {
        $ABfaceCenter = csm_Arrays_average($A, $B);
        $ABfaceAxis = 0;
        while (!$ABfaceCenter.data[$ABfaceAxis]) {
            $ABfaceAxis = $ABfaceAxis + 1 | 0;
        }
        $ABfaceSign = $A.data[$ABfaceAxis] < 0 ? (-1) : 1;
        $BCfaceCenter = csm_Arrays_average($B, $C);
        $BCfaceAxis = 0;
        while (!$BCfaceCenter.data[$BCfaceAxis]) {
            $BCfaceAxis = $BCfaceAxis + 1 | 0;
        }
        $BCfaceSign = $B.data[$BCfaceAxis] < 0 ? (-1) : 1;
        $AB = $rt_createArray($rt_arraycls($rt_intcls), 1);
        $AB.data[0] = $A;
        $Lcycle = $rt_createArray($rt_arraycls($rt_intcls), 1);
        $Lcycle.data[0] = $B;
        $AB = csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords($ABfaceAxis, $ABfaceSign, $AB, $Lcycle, 1, $debugLevel);
        csm_NdSolve_access$000($AB.data.length == 2 ? 1 : 0);
        $Lcycle = $rt_createArray($rt_arraycls($rt_intcls), 1);
        $Lcycle.data[0] = $B;
        $A = $rt_createArray($rt_arraycls($rt_intcls), 1);
        $A.data[0] = $C;
        $BC = csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords($BCfaceAxis, $BCfaceSign, $Lcycle, $A, 1, $debugLevel);
        csm_NdSolve_access$000($BC.data.length == 2 ? 1 : 0);
        $solution = csm_Arrays_concat4($AB, $BC, $AB, $BC);
    } else
        $solution = csm_NdSolve$SolveStuff_cycle_L_of_kslabs($d - $k | 0, $n, $d, $A, $B, $C, $debugLevel);
    if (var$9 >= 0) {
        var$7 = jl_System_out();
        var$8 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$8);
        jl_AbstractStringBuilder_append(var$8, $rt_s(120));
        jl_AbstractStringBuilder_append(var$8, csm_Arrays_toString($solution));
        var$8 = jl_AbstractStringBuilder_toString(var$8);
        otcic_JsConsolePrintStream_println(var$7, var$8);
    }
    if (var$6 >= 0) {
        var$7 = jl_System_out();
        var$8 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$8);
        jl_AbstractStringBuilder_append(var$8, $rt_s(121));
        var$8 = jl_StringBuilder_append0(var$8, $k);
        jl_AbstractStringBuilder_append(var$8, $rt_s(110));
        var$8 = jl_AbstractStringBuilder_toString(var$8);
        otcic_JsConsolePrintStream_println(var$7, var$8);
    }
    return $solution;
},
csm_NdSolve$SolveStuff_cycle_L_of_kslabs = ($k, $n, $nDims, $a, $b, $c, $debugLevel) => {
    let var$8, var$9, var$10, $UfaceAxis, $B, $C, $D, $UfaceSign, $LfaceAxis, $LfaceSign, $FfaceAxis, $FfaceSign, $RfaceSign, $U, $L, $R, $Uprime, $solution, $d, $faceAxis, $faceSign, $A, $foo, $bar;
    var$8 = $rt_compare($debugLevel, 2);
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$10);
        jl_AbstractStringBuilder_append(var$10, $rt_s(122));
        var$10 = jl_StringBuilder_append0(var$10, $k);
        jl_AbstractStringBuilder_append(var$10, $rt_s(123));
        var$10 = jl_AbstractStringBuilder_toString(var$10);
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    $UfaceAxis = $rt_compare($k, $nDims - 3 | 0);
    csm_NdSolve_access$000($UfaceAxis <= 0 ? 1 : 0);
    if (!$UfaceAxis) {
        $UfaceAxis = 0;
        while (true) {
            $B = $a.data;
            if ($B[$UfaceAxis]) {
                $C = $b.data;
                if ($B[$UfaceAxis] == $C[$UfaceAxis]) {
                    $D = $c.data;
                    if ($C[$UfaceAxis] == $D[$UfaceAxis])
                        break;
                }
            }
            $UfaceAxis = $UfaceAxis + 1 | 0;
        }
        $UfaceSign = $B[$UfaceAxis] < 0 ? (-1) : 1;
        $LfaceAxis = 0;
        while (!($B[$LfaceAxis] && $B[$LfaceAxis] != $C[$LfaceAxis] && $C[$LfaceAxis] == $D[$LfaceAxis])) {
            $LfaceAxis = $LfaceAxis + 1 | 0;
        }
        $LfaceSign = $C[$LfaceAxis] < 0 ? (-1) : 1;
        $FfaceAxis = 0;
        while (!($B[$FfaceAxis] && $B[$FfaceAxis] == $C[$FfaceAxis] && $C[$FfaceAxis] != $D[$FfaceAxis])) {
            $FfaceAxis = $FfaceAxis + 1 | 0;
        }
        $FfaceSign = $D[$FfaceAxis] < 0 ? (-1) : 1;
        $RfaceSign =  -$LfaceSign | 0;
        $U = csm_NdSolve$PuzzleManipulation_makeTwist90($UfaceAxis, $UfaceSign, $FfaceAxis, $FfaceSign, $LfaceAxis, $LfaceSign, 1);
        $L = csm_NdSolve$PuzzleManipulation_makeTwist90($LfaceAxis, $LfaceSign, $UfaceAxis, $UfaceSign, $FfaceAxis, $FfaceSign, 1);
        $R = csm_NdSolve$PuzzleManipulation_makeTwist90($LfaceAxis, $RfaceSign, $FfaceAxis, $FfaceSign, $UfaceAxis, $UfaceSign, 1);
        $Uprime = csm_NdSolve$PuzzleManipulation_reverseMove($U);
        $solution = $rt_wrapArray($rt_arraycls($rt_intcls), [$U, $R, $Uprime, csm_NdSolve$PuzzleManipulation_reverseMove($L), $U, csm_NdSolve$PuzzleManipulation_reverseMove($R), $Uprime, $L]);
    } else {
        $d = csm_Arrays_plus(csm_Arrays_minus($a, $b), $c);
        $faceAxis = 0;
        while (true) {
            $B = $a.data;
            if ($B[$faceAxis]) {
                $D = $b.data;
                if ($B[$faceAxis] == $D[$faceAxis]) {
                    $C = $c.data;
                    if ($D[$faceAxis] == $C[$faceAxis])
                        break;
                }
            }
            $faceAxis = $faceAxis + 1 | 0;
        }
        $faceSign = $B[$faceAxis] < 0 ? (-1) : 1;
        $A = csm_Arrays_copy($a);
        $A.data[$faceAxis] = 0;
        $B = csm_Arrays_copy($b);
        $B.data[$faceAxis] = 0;
        (csm_Arrays_copy($c)).data[$faceAxis] = 0;
        $D = csm_Arrays_copy($d);
        $D.data[$faceAxis] = 0;
        $foo = csm_NdSolve$SolveStuff_cycle_L_of_kslabs($k + 1 | 0, $n, $nDims, $D, $A, $B, $debugLevel);
        $bar = csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords($faceAxis, $faceSign, $rt_wrapArray($rt_arraycls($rt_intcls), [$a, $b]), $rt_wrapArray($rt_arraycls($rt_intcls), [$b, $c]), 1, $debugLevel);
        $B = $bar.data;
        csm_NdSolve_access$000($B.length == 1 ? 1 : 0);
        csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90coords($n, $B[0], $a), $b));
        csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90coords($n, $B[0], $b), $c));
        csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90coords($n, $B[0], $c), $d));
        csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90coords($n, $B[0], $d), $a));
        $solution = csm_Arrays_concat4($foo, $bar, csm_NdSolve$PuzzleManipulation_reverseMoves($foo), csm_NdSolve$PuzzleManipulation_reverseMoves($bar));
    }
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$10);
        jl_AbstractStringBuilder_append(var$10, $rt_s(124));
        var$10 = jl_StringBuilder_append0(var$10, $k);
        jl_AbstractStringBuilder_append(var$10, $rt_s(123));
        var$10 = jl_AbstractStringBuilder_toString(var$10);
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    return $solution;
},
csm_NdSolve$SolveStuff_take_tricycle_to_L_of_ksticker_cubies_INDICES = ($k, $n, $d, $tricycle, $debugLevel) => {
    let var$6, var$7, var$8, $C, $A, $B, $solution, $BhelperFaceAxis, $BtargetFaceAxis, $BtargetFaceSign, $Cwaystation, $Btarget, $Ctarget, $BhelperFaceSign, $Bwaystation, $axisToZeroOut, $i, $CtargetFaceAxis, $CtargetFaceSign, $ChelperFaceAxis, $ChelperFaceSign, $Lcycle;
    var$6 = $rt_compare($debugLevel, 2);
    if (var$6 >= 0) {
        var$7 = jl_System_out();
        var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(125)), $k), $rt_s(110)));
        otcic_JsConsolePrintStream_println(var$7, var$8);
    }
    $C = $tricycle.data;
    $A = csm_NdSolve$Utils_indexToCoords($n, $C[0]);
    $B = csm_NdSolve$Utils_indexToCoords($n, $C[1]);
    $C = $C.length != 2 ? csm_NdSolve$Utils_indexToCoords($n, $C[2]) : null;
    $d = $rt_compare($debugLevel, 3);
    if ($d >= 0) {
        var$8 = jl_System_out();
        var$7 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(126)), csm_Arrays_toString($tricycle)));
        otcic_JsConsolePrintStream_println(var$8, var$7);
        var$8 = jl_System_out();
        var$7 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(127)), csm_Arrays_toString($A)));
        otcic_JsConsolePrintStream_println(var$8, var$7);
        var$8 = jl_System_out();
        var$7 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(128)), csm_Arrays_toString($B)));
        otcic_JsConsolePrintStream_println(var$8, var$7);
        var$8 = jl_System_out();
        var$7 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(129)), csm_Arrays_toString($C)));
        otcic_JsConsolePrintStream_println(var$8, var$7);
    }
    csm_NdSolve_access$000(!csm_Arrays_equals($A, $B) ? 1 : 0);
    if ($C !== null) {
        csm_NdSolve_access$000(!csm_Arrays_equals($B, $C) ? 1 : 0);
        csm_NdSolve_access$000(!csm_Arrays_equals($C, $A) ? 1 : 0);
    }
    $solution = $rt_createArray($rt_arraycls($rt_intcls), 0);
    $BhelperFaceAxis = $rt_compare(csm_Arrays_nIndicesDifferent($A, $B), 1);
    csm_NdSolve_access$000($BhelperFaceAxis >= 0 ? 1 : 0);
    if ($BhelperFaceAxis > 0) {
        $BtargetFaceAxis = 0;
        while (true) {
            $tricycle = $A.data;
            if ($tricycle[$BtargetFaceAxis])
                break;
            $BtargetFaceAxis = $BtargetFaceAxis + 1 | 0;
        }
        $BtargetFaceSign = $tricycle[$BtargetFaceAxis] < 0 ? 1 : (-1);
        $Cwaystation = $B.data;
        $Btarget = csm_Arrays_copy($A);
        $Ctarget = $Btarget.data;
        $Ctarget[$BtargetFaceAxis] =  -$tricycle[$BtargetFaceAxis] | 0;
        if ($Cwaystation[$BtargetFaceAxis] != $Ctarget[$BtargetFaceAxis]) {
            $BhelperFaceAxis = 0;
            while (!($Cwaystation[$BhelperFaceAxis] && $tricycle[$BhelperFaceAxis] != $Cwaystation[$BhelperFaceAxis])) {
                $BhelperFaceAxis = $BhelperFaceAxis + 1 | 0;
            }
            $BhelperFaceSign = $Cwaystation[$BhelperFaceAxis] < 0 ? (-1) : 1;
            csm_NdSolve_access$000($BhelperFaceAxis != $BtargetFaceAxis ? 1 : 0);
            $Bwaystation = csm_Arrays_copy($B);
            $tricycle = $Bwaystation.data;
            $tricycle[$BtargetFaceAxis] = $Ctarget[$BtargetFaceAxis];
            if (!$Cwaystation[$BtargetFaceAxis]) {
                $axisToZeroOut = 0;
                while (!($axisToZeroOut != $BhelperFaceAxis && $axisToZeroOut != $BtargetFaceAxis && $tricycle[$axisToZeroOut] && jl_Math_abs($tricycle[$axisToZeroOut]) == jl_Math_abs($tricycle[$BtargetFaceAxis]))) {
                    $axisToZeroOut = $axisToZeroOut + 1 | 0;
                }
                $tricycle[$axisToZeroOut] = 0;
            }
            $tricycle = $rt_createArray($rt_arraycls($rt_intcls), 1);
            $tricycle.data[0] = $B;
            $B = $rt_createArray($rt_arraycls($rt_intcls), 1);
            $B.data[0] = $Bwaystation;
            $solution = csm_Arrays_concat($solution, csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords($BhelperFaceAxis, $BhelperFaceSign, $tricycle, $B, 1, $debugLevel));
        } else
            $Bwaystation = $B;
        $tricycle = $rt_createArray($rt_arraycls($rt_intcls), 1);
        $tricycle.data[0] = $Bwaystation;
        $B = $rt_createArray($rt_arraycls($rt_intcls), 1);
        $B.data[0] = $Btarget;
        $solution = csm_Arrays_concat($solution, csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords($BtargetFaceAxis, $BtargetFaceSign, $tricycle, $B, 1, $debugLevel));
    } else
        $Btarget = $B;
    csm_NdSolve_access$000(csm_Arrays_nIndicesDifferent($A, $Btarget) == 1 ? 1 : 0);
    csm_NdSolve_access$000(csm_Arrays_normSqrd($A) == csm_Arrays_normSqrd($Btarget) ? 1 : 0);
    if ($C !== null) {
        $i = 0;
        while (true) {
            $tricycle = $solution.data;
            if ($i >= $tricycle.length)
                break;
            $C = csm_NdSolve$PuzzleManipulation_twist90coords($n, $tricycle[$i], $C);
            $i = $i + 1 | 0;
        }
        csm_NdSolve_access$000(csm_Arrays_nIndicesDifferent($A, $Btarget) == 1 ? 1 : 0);
        csm_NdSolve_access$000(!csm_Arrays_equals($Btarget, $C) ? 1 : 0);
        csm_NdSolve_access$000(!csm_Arrays_equals($C, $A) ? 1 : 0);
        $BhelperFaceAxis = $rt_compare(csm_Arrays_nIndicesDifferent($Btarget, $C), 1);
        csm_NdSolve_access$000($BhelperFaceAxis >= 0 ? 1 : 0);
        if ($BhelperFaceAxis > 0) {
            $CtargetFaceAxis = 0;
            while (true) {
                $Bwaystation = $Btarget.data;
                if ($Bwaystation[$CtargetFaceAxis]) {
                    $Cwaystation = $A.data;
                    if ($Bwaystation[$CtargetFaceAxis] == $Cwaystation[$CtargetFaceAxis])
                        break;
                }
                $CtargetFaceAxis = $CtargetFaceAxis + 1 | 0;
            }
            $CtargetFaceSign = $Bwaystation[$CtargetFaceAxis] < 0 ? 1 : (-1);
            $B = $C.data;
            $Ctarget = csm_Arrays_copy($Btarget);
            $tricycle = $Ctarget.data;
            $tricycle[$CtargetFaceAxis] =  -$Bwaystation[$CtargetFaceAxis] | 0;
            if ($B[$CtargetFaceAxis] != $tricycle[$CtargetFaceAxis]) {
                $ChelperFaceAxis = 0;
                while (!($B[$ChelperFaceAxis] && $Bwaystation[$ChelperFaceAxis] != $B[$ChelperFaceAxis] && $Cwaystation[$ChelperFaceAxis] != $B[$ChelperFaceAxis])) {
                    $ChelperFaceAxis = $ChelperFaceAxis + 1 | 0;
                }
                $ChelperFaceSign = $B[$ChelperFaceAxis] < 0 ? (-1) : 1;
                csm_NdSolve_access$000($ChelperFaceAxis != $CtargetFaceAxis ? 1 : 0);
                $Cwaystation = csm_Arrays_copy($C);
                $Bwaystation = $Cwaystation.data;
                $Bwaystation[$CtargetFaceAxis] = $tricycle[$CtargetFaceAxis];
                if (!$B[$CtargetFaceAxis]) {
                    $axisToZeroOut = 0;
                    while (!($axisToZeroOut != $ChelperFaceAxis && $axisToZeroOut != $CtargetFaceAxis && $Bwaystation[$axisToZeroOut] && jl_Math_abs($Bwaystation[$axisToZeroOut]) == jl_Math_abs($Bwaystation[$CtargetFaceAxis]))) {
                        $axisToZeroOut = $axisToZeroOut + 1 | 0;
                    }
                    $Bwaystation[$axisToZeroOut] = 0;
                }
                $tricycle = $rt_createArray($rt_arraycls($rt_intcls), 1);
                $tricycle.data[0] = $C;
                $C = $rt_createArray($rt_arraycls($rt_intcls), 1);
                $C.data[0] = $Cwaystation;
                $solution = csm_Arrays_concat($solution, csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords($ChelperFaceAxis, $ChelperFaceSign, $tricycle, $C, 1, $debugLevel));
            } else
                $Cwaystation = $C;
            $tricycle = $rt_createArray($rt_arraycls($rt_intcls), 1);
            $tricycle.data[0] = $Cwaystation;
            $C = $rt_createArray($rt_arraycls($rt_intcls), 1);
            $C.data[0] = $Ctarget;
            $solution = csm_Arrays_concat($solution, csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords($CtargetFaceAxis, $CtargetFaceSign, $tricycle, $C, 1, $debugLevel));
        } else
            $Ctarget = $C;
        csm_NdSolve_access$000(csm_Arrays_nIndicesDifferent($A, $Btarget) == 1 ? 1 : 0);
        csm_NdSolve_access$000(csm_Arrays_normSqrd($A) == csm_Arrays_normSqrd($Btarget) ? 1 : 0);
        csm_NdSolve_access$000(csm_Arrays_nIndicesDifferent($Btarget, $Ctarget) == 1 ? 1 : 0);
        csm_NdSolve_access$000(csm_Arrays_nIndicesDifferent($Ctarget, $A) == 2 ? 1 : 0);
        csm_NdSolve_access$000(csm_Arrays_normSqrd($Btarget) == csm_Arrays_normSqrd($Ctarget) ? 1 : 0);
    } else
        $Ctarget = $C;
    $Lcycle = $rt_wrapArray($rt_arraycls($rt_intcls), [csm_NdSolve$Utils_coordsToIndex($n, $A), csm_NdSolve$Utils_coordsToIndex($n, $Btarget)]);
    if ($Ctarget !== null)
        $Lcycle = csm_Arrays_append($Lcycle, csm_NdSolve$Utils_coordsToIndex($n, $Ctarget));
    if ($d >= 0) {
        var$8 = jl_System_out();
        var$7 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(130)), csm_Arrays_toString($solution)));
        otcic_JsConsolePrintStream_println(var$8, var$7);
    }
    if (var$6 >= 0) {
        var$8 = jl_System_out();
        var$7 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(131)), $k), $rt_s(110)));
        otcic_JsConsolePrintStream_println(var$8, var$7);
    }
    return $rt_wrapArray(jl_Object, [$solution, $Lcycle]);
},
csm_NdSolve$SolveStuff_find_rotation_sequence_taking_these_coords_to_those_coords = ($theseCoords, $thoseCoords, $returnNullIfFailedButIsMirrorImage, $debugLevel) => {
    let var$5, $iThese, var$7, var$8, var$9, var$10, var$11, $i, $d, $i_0, $happy, var$16, $antihappy, var$18, $solution, $remainingUnhappyAxis, $j, $iTwice, $toAxis, $fromAxis, $otherAntihappyAxis, $iPicky, $picky;
    var$5 = $rt_compare($debugLevel, 2);
    if (var$5 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(132));
    $iThese = $rt_compare($debugLevel, 3);
    if ($iThese >= 0) {
        var$7 = jl_System_out();
        var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(133)), csm_Arrays_toString($theseCoords)));
        otcic_JsConsolePrintStream_println(var$7, var$8);
    }
    if ($iThese >= 0) {
        var$7 = jl_System_out();
        var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(134)), csm_Arrays_toString($thoseCoords)));
        otcic_JsConsolePrintStream_println(var$7, var$8);
    }
    var$9 = $thoseCoords.data;
    var$10 = csm_Arrays_shallowCopy($theseCoords);
    var$11 = var$10.data;
    $i = var$11.length;
    csm_NdSolve_access$000($i == var$9.length ? 1 : 0);
    $d = $i ? var$11[0].data.length : 0;
    $i_0 = 0;
    while ($i_0 < $i) {
        csm_NdSolve_access$000(csm_Arrays_normSqrd(var$11[$i_0]) == csm_Arrays_normSqrd(var$9[$i_0]) ? 1 : 0);
        $i_0 = $i_0 + 1 | 0;
    }
    $happy = $rt_createBooleanArray($d);
    var$16 = $happy.data;
    $antihappy = $rt_createBooleanArray($d);
    var$18 = $antihappy.data;
    $i = 0;
    while ($i < $d) {
        var$16[$i] = csm_Arrays_columnEquals(var$10, $i, $thoseCoords, $i, 1);
        var$18[$i] = csm_Arrays_columnEquals(var$10, $i, $thoseCoords, $i, (-1));
        $i = $i + 1 | 0;
    }
    $solution = $rt_createArray($rt_arraycls($rt_intcls), 0);
    $i = $rt_compare($debugLevel, 4);
    if ($i >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(135));
    $i_0 = 0;
    while (true) {
        if ($i_0 >= $d) {
            if ($i >= 0)
                otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(136));
            $remainingUnhappyAxis = (-1);
            $i_0 = 0;
            while ($i_0 < $d) {
                if (!var$16[$i_0]) {
                    $j = $i_0 + 1 | 0;
                    a: {
                        while ($j < $d) {
                            if (!var$16[$j]) {
                                if ($i >= 0) {
                                    var$7 = jl_System_out();
                                    var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(137)), $i_0), $rt_s(67)), $j), $rt_s(138)));
                                    otcic_JsConsolePrintStream_println(var$7, var$8);
                                }
                                $iTwice = 0;
                                while ($iTwice < 2) {
                                    $solution = csm_Arrays_append($solution, $rt_createIntArrayFromData([$i_0, $j]));
                                    var$10 = csm_NdSolve$PuzzleManipulation_rot90coordss($i_0, $j, var$10);
                                    $iTwice = $iTwice + 1 | 0;
                                }
                                var$16[$i_0] = 1;
                                var$18[$i_0] = 0;
                                var$16[$j] = 1;
                                var$18[$j] = 0;
                                break a;
                            }
                            $j = $j + 1 | 0;
                        }
                    }
                    if (!var$16[$i_0])
                        $remainingUnhappyAxis = $i_0;
                }
                $i_0 = $i_0 + 1 | 0;
            }
            if ($remainingUnhappyAxis != (-1)) {
                if ($i >= 0) {
                    var$7 = jl_System_out();
                    var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(139)), $remainingUnhappyAxis), $rt_s(140)));
                    otcic_JsConsolePrintStream_println(var$7, var$8);
                }
                csm_NdSolve_access$000(!var$16[$remainingUnhappyAxis] ? 1 : 0);
                if ($iThese >= 0)
                    otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(141));
                $toAxis = 0;
                b: {
                    c: {
                        while ($toAxis < $d) {
                            if ($toAxis != $remainingUnhappyAxis) {
                                $debugLevel = 1;
                                if (csm_Arrays_columnEquals(var$10, $remainingUnhappyAxis, var$10, $toAxis, $debugLevel))
                                    break c;
                                $debugLevel = (-1);
                                if (csm_Arrays_columnEquals(var$10, $remainingUnhappyAxis, var$10, $toAxis, $debugLevel))
                                    break c;
                            }
                            $toAxis = $toAxis + 1 | 0;
                        }
                        break b;
                    }
                    $debugLevel = $rt_compare($debugLevel, 1);
                    $fromAxis = !$debugLevel ? $remainingUnhappyAxis : $toAxis;
                    if ($debugLevel)
                        $toAxis = $remainingUnhappyAxis;
                    if ($i >= 0) {
                        var$7 = jl_System_out();
                        var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(137)), $fromAxis), $rt_s(67)), $toAxis), $rt_s(2)));
                        otcic_JsConsolePrintStream_println(var$7, var$8);
                    }
                    $solution = csm_Arrays_append($solution, $rt_createIntArrayFromData([$fromAxis, $toAxis]));
                    var$10 = csm_NdSolve$PuzzleManipulation_rot90coordss($fromAxis, $toAxis, var$10);
                    var$16[$remainingUnhappyAxis] = 1;
                    var$18[$remainingUnhappyAxis] = 0;
                }
                d: {
                    if (!var$16[$remainingUnhappyAxis]) {
                        if ($iThese >= 0)
                            otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(142));
                        $j = 0;
                        while ($j < $d) {
                            if ($j != $remainingUnhappyAxis && csm_Arrays_columnEquals(var$10, $j, var$10, $j, (-1))) {
                                if ($i >= 0) {
                                    var$7 = jl_System_out();
                                    var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(137)), $remainingUnhappyAxis), $rt_s(67)), $j), $rt_s(138)));
                                    otcic_JsConsolePrintStream_println(var$7, var$8);
                                }
                                $iTwice = 0;
                                while ($iTwice < 2) {
                                    $solution = csm_Arrays_append($solution, $rt_createIntArrayFromData([$remainingUnhappyAxis, $j]));
                                    var$10 = csm_NdSolve$PuzzleManipulation_rot90coordss($remainingUnhappyAxis, $j, var$10);
                                    $iTwice = $iTwice + 1 | 0;
                                }
                                var$16[$remainingUnhappyAxis] = 1;
                                var$18[$remainingUnhappyAxis] = 0;
                                break d;
                            }
                            $j = $j + 1 | 0;
                        }
                    }
                }
                e: {
                    if (!var$16[$remainingUnhappyAxis]) {
                        if ($iThese >= 0)
                            otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(143));
                        $j = 0;
                        while ($j < $d) {
                            if ($j != $remainingUnhappyAxis) {
                                $otherAntihappyAxis = 0;
                                f: {
                                    g: {
                                        while ($otherAntihappyAxis < $d) {
                                            if ($otherAntihappyAxis != $remainingUnhappyAxis && $otherAntihappyAxis != $j) {
                                                $iTwice = 1;
                                                if (csm_Arrays_columnEquals(var$10, $j, var$10, $otherAntihappyAxis, $iTwice))
                                                    break g;
                                                $iTwice = (-1);
                                                if (csm_Arrays_columnEquals(var$10, $j, var$10, $otherAntihappyAxis, $iTwice))
                                                    break g;
                                            }
                                            $otherAntihappyAxis = $otherAntihappyAxis + 1 | 0;
                                        }
                                        break f;
                                    }
                                    if ($i >= 0) {
                                        var$7 = jl_System_out();
                                        var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(137)), $j), $rt_s(67)), $otherAntihappyAxis), $rt_s(2)));
                                        otcic_JsConsolePrintStream_println(var$7, var$8);
                                    }
                                    $solution = csm_Arrays_append($solution, $rt_createIntArrayFromData([$j, $otherAntihappyAxis]));
                                    var$10 = csm_NdSolve$PuzzleManipulation_rot90coordss($j, $otherAntihappyAxis, var$10);
                                    if ($iTwice == 1)
                                        $otherAntihappyAxis = $j;
                                    if ($i >= 0) {
                                        var$7 = jl_System_out();
                                        var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(137)), $remainingUnhappyAxis), $rt_s(67)), $otherAntihappyAxis), $rt_s(138)));
                                        otcic_JsConsolePrintStream_println(var$7, var$8);
                                    }
                                    $iTwice = 0;
                                    while ($iTwice < 2) {
                                        $solution = csm_Arrays_append($solution, $rt_createIntArrayFromData([$remainingUnhappyAxis, $otherAntihappyAxis]));
                                        var$10 = csm_NdSolve$PuzzleManipulation_rot90coordss($remainingUnhappyAxis, $otherAntihappyAxis, var$10);
                                        $iTwice = $iTwice + 1 | 0;
                                    }
                                    var$16[$remainingUnhappyAxis] = 1;
                                    var$18[$remainingUnhappyAxis] = 0;
                                }
                                if (var$16[$remainingUnhappyAxis])
                                    break e;
                            }
                            $j = $j + 1 | 0;
                        }
                    }
                }
                if (!var$16[$remainingUnhappyAxis]) {
                    if (!$returnNullIfFailedButIsMirrorImage)
                        $rt_throw(jl_Error__init_(jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(144)), csm_Arrays_toString($theseCoords)), $rt_s(145)), csm_Arrays_toString($thoseCoords)), $rt_s(146)))));
                    if (var$5 >= 0)
                        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(147));
                    return null;
                }
            }
            $i = 0;
            while ($i < $d) {
                csm_NdSolve_access$000(var$16[$i] == csm_Arrays_columnEquals(var$10, $i, $thoseCoords, $i, 1) ? 1 : 0);
                csm_NdSolve_access$000(var$18[$i] == csm_Arrays_columnEquals(var$10, $i, $thoseCoords, $i, (-1)) ? 1 : 0);
                csm_NdSolve_access$000(var$16[$i]);
                $i = $i + 1 | 0;
            }
            if ($iThese >= 0) {
                var$7 = jl_System_out();
                var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(148)), csm_Arrays_toString($solution)));
                otcic_JsConsolePrintStream_println(var$7, var$8);
            }
            $iThese = 0;
            while ($iThese < var$10.data.length) {
                csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_rot90sCoords($solution, $theseCoords.data[$iThese]), var$9[$iThese]));
                $iThese = $iThese + 1 | 0;
            }
            if (var$5 >= 0)
                otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(149));
            return $solution;
        }
        if ($i >= 0) {
            var$7 = jl_System_out();
            var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(150)), csm_Arrays_toString(var$10)));
            otcic_JsConsolePrintStream_println(var$7, var$8);
        }
        if ($i >= 0) {
            var$7 = jl_System_out();
            var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(151)), csm_Arrays_toString($thoseCoords)));
            otcic_JsConsolePrintStream_println(var$7, var$8);
        }
        if ($i >= 0) {
            var$7 = jl_System_out();
            var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(152)), csm_Arrays_toString($happy)));
            otcic_JsConsolePrintStream_println(var$7, var$8);
        }
        if ($i >= 0) {
            var$7 = jl_System_out();
            var$8 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(153)), csm_Arrays_toString($antihappy)));
            otcic_JsConsolePrintStream_println(var$7, var$8);
        }
        if ($i >= 0) {
            var$7 = jl_System_out();
            var$8 = jl_StringBuilder_toString(jl_StringBuilder_append2(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(154)), $i_0), $rt_s(155)), var$16[$i_0]));
            otcic_JsConsolePrintStream_println(var$7, var$8);
        }
        if ($i >= 0) {
            var$7 = jl_System_out();
            var$8 = jl_StringBuilder_toString(jl_StringBuilder_append2(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(156)), $i_0), $rt_s(155)), var$18[$i_0]));
            otcic_JsConsolePrintStream_println(var$7, var$8);
        }
        if (!var$16[$i_0] && !var$18[$i_0]) {
            $iPicky = 0;
            h: {
                while ($iPicky < 2) {
                    $picky = !$iPicky ? 1 : 0;
                    if ($i >= 0) {
                        var$7 = jl_System_out();
                        var$8 = jl_StringBuilder_toString(jl_StringBuilder_append2(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(157)), $picky));
                        otcic_JsConsolePrintStream_println(var$7, var$8);
                    }
                    $j = $i_0 + 1 | 0;
                    i: {
                        j: {
                            k: {
                                while ($j < $d) {
                                    if (!var$16[$j] && !var$18[$j]) {
                                        if (csm_Arrays_columnEquals(var$10, $j, $thoseCoords, $i_0, 1)) {
                                            if (!$picky)
                                                break j;
                                            if (csm_Arrays_columnEquals(var$10, $i_0, $thoseCoords, $j, (-1)))
                                                break j;
                                        }
                                        if (csm_Arrays_columnEquals(var$10, $j, $thoseCoords, $i_0, (-1))) {
                                            if (!$picky)
                                                break k;
                                            if (csm_Arrays_columnEquals(var$10, $i_0, $thoseCoords, $j, 1))
                                                break k;
                                        }
                                    }
                                    $j = $j + 1 | 0;
                                }
                                break i;
                            }
                            if ($i >= 0) {
                                var$7 = jl_System_out();
                                var$8 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(137)), $i_0), $rt_s(67)), $j));
                                otcic_JsConsolePrintStream_println(var$7, var$8);
                            }
                            $solution = csm_Arrays_append($solution, $rt_createIntArrayFromData([$i_0, $j]));
                            var$10 = csm_NdSolve$PuzzleManipulation_rot90coordss($i_0, $j, var$10);
                            var$16[$i_0] = 1;
                            var$18[$i_0] = csm_Arrays_columnEquals(var$10, $i_0, $thoseCoords, $i_0, (-1));
                            if ($picky)
                                var$16[$j] = 1;
                            var$18[$j] = csm_Arrays_columnEquals(var$10, $j, $thoseCoords, $j, (-1));
                            break i;
                        }
                        if ($i >= 0) {
                            var$7 = jl_System_out();
                            var$8 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(137)), $j), $rt_s(67)), $i_0));
                            otcic_JsConsolePrintStream_println(var$7, var$8);
                        }
                        $solution = csm_Arrays_append($solution, $rt_createIntArrayFromData([$j, $i_0]));
                        var$10 = csm_NdSolve$PuzzleManipulation_rot90coordss($j, $i_0, var$10);
                        var$16[$i_0] = 1;
                        var$18[$i_0] = csm_Arrays_columnEquals(var$10, $i_0, $thoseCoords, $i_0, (-1));
                        if ($picky)
                            var$16[$j] = 1;
                        var$18[$j] = csm_Arrays_columnEquals(var$10, $j, $thoseCoords, $j, (-1));
                    }
                    if (var$16[$i_0])
                        break h;
                    $iPicky = $iPicky + 1 | 0;
                }
            }
            if (!var$16[$i_0])
                break;
        }
        $i_0 = $i_0 + 1 | 0;
    }
    $rt_throw(jl_Error__init_(jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(144)), csm_Arrays_toString($theseCoords)), $rt_s(145)), csm_Arrays_toString($thoseCoords)))));
},
csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords = ($faceAxis, $faceSign, $theseCoords, $thoseCoords, $slicesMask, $debugLevel) => {
    let $faceCenter, $d, $twists, $i;
    $faceCenter = $theseCoords.data;
    if ($faceCenter.length) {
        $faceCenter = csm_Arrays_repeat(0, $faceCenter[0].data.length);
        $faceCenter.data[$faceAxis] = $faceSign;
        $theseCoords = (csm_NdSolve$SolveStuff_find_rotation_sequence_taking_these_coords_to_those_coords(csm_Arrays_append($theseCoords, $faceCenter), csm_Arrays_append($thoseCoords, $faceCenter), 0, $debugLevel)).data;
        $d = $theseCoords.length;
        $twists = $rt_createArray($rt_arraycls($rt_intcls), $d);
        $faceCenter = $twists.data;
        $i = 0;
        while ($i < $d) {
            $faceCenter[$i] = $rt_createIntArrayFromData([$faceAxis, $faceSign, $theseCoords[$i].data[0], $theseCoords[$i].data[1], $slicesMask]);
            $i = $i + 1 | 0;
        }
        return $twists;
    }
    return $rt_createIntMultiArray([5, 0]);
},
csm_NdSolve$SolveStuff_orient_ksticker_cubies = ($k, $n, $d, $puzzleIndices, $debugLevel) => {
    let var$6, $twirlPairs, $happyHelperTwirl, $solution, $cyclesArrayList, $iHelperCycleMaybe, $scratch, $nIndices, $iIndex, $timesHappyHelperTwirlHelped, $index, $flipPair, $cycle, $cycles, $isKStickerCubieSticker, $i, $i_0, $j, $iCycle, $flipPairs, $happyHelperFlip, $cubieCenter, $helperCycle, $toAxis, $helperCycle_0, $twirlPair, $nFlipPairs, $jCycle, $happyHelperUnTwirl, $cycle_0, $cubieCenter_0, $iHelperCycle, $B, $abc, $hij, $jih, $abc_isSameOrientationAs_hij, $abc_isSameOrientationAs_jih, $temp, $cycleIsSameOrientationAsHappyHelperTwirl,
    $cycleIsSameOrientationAsHappyHelperUnTwirl, $otherTwirl, $otherUnTwirl, $nTwirlPairs;
    var$6 = $rt_compare($debugLevel, 1);
    if (var$6 >= 0) {
        $twirlPairs = jl_System_out();
        $happyHelperTwirl = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(158)), $k), $rt_s(110)));
        otcic_JsConsolePrintStream_println($twirlPairs, $happyHelperTwirl);
    }
    $solution = ju_ArrayList__init_();
    $cyclesArrayList = ju_ArrayList__init_();
    $twirlPairs = jl_Object__init_();
    $iHelperCycleMaybe = $n + 2 | 0;
    $scratch = csm_Arrays_repeat0($twirlPairs, $iHelperCycleMaybe, $d);
    $nIndices = csm_Arrays_intpow($iHelperCycleMaybe, $d);
    $iIndex = 0;
    $timesHappyHelperTwirlHelped = $n + 1 | 0;
    while ($iIndex < $nIndices) {
        $index = csm_Arrays_unFlatIndex($iIndex, $iHelperCycleMaybe, $d);
        $flipPair = (csm_NdSolve$Utils_histogram($iHelperCycleMaybe, $index)).data;
        if (($flipPair[0] + $flipPair[$timesHappyHelperTwirlHelped] | 0) == 1 && ((($flipPair[0] + $flipPair[1] | 0) + $flipPair[$n] | 0) + $flipPair[$timesHappyHelperTwirlHelped] | 0) == $k ? 1 : 0) {
            $cycle = $rt_createArray($rt_arraycls($rt_intcls), 0);
            while (csm_Arrays_get($scratch, $index) !== null) {
                $cycle = csm_Arrays_append($cycle, $index);
                csm_Arrays_set($scratch, $index, null);
                $index = csm_Arrays_get($puzzleIndices, $index);
            }
            if ($cycle.data.length > 1)
                ju_ArrayList_add($cyclesArrayList, $cycle);
        }
        $iIndex = $iIndex + 1 | 0;
    }
    $flipPair = $rt_createArray($rt_arraycls($rt_arraycls($rt_intcls)), 0);
    $cycles = ju_AbstractCollection_toArray($cyclesArrayList, $flipPair);
    $isKStickerCubieSticker = $rt_compare($debugLevel, 2);
    if ($isKStickerCubieSticker >= 0) {
        $puzzleIndices = jl_System_out();
        $twirlPairs = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(111)), csm_Arrays_toString($cycles)));
        otcic_JsConsolePrintStream_println($puzzleIndices, $twirlPairs);
    }
    $i = 0;
    while (true) {
        $index = $cycles.data;
        $i_0 = $index.length;
        if ($i >= $i_0)
            break;
        $j = 1;
        while ($j < $index[$i].data.length) {
            csm_NdSolve_access$000(csm_NdSolve$Utils_areOnSameCubie($n, $index[$i].data[$j], $index[$i].data[0]));
            $j = $j + 1 | 0;
        }
        $i = $i + 1 | 0;
    }
    a: {
        $iCycle = $rt_compare($k, $d);
        if ($iCycle < 0) {
            $flipPairs = ju_ArrayList__init_();
            $happyHelperFlip = null;
            $iCycle = 0;
            $flipPair = $happyHelperFlip;
            while ($iCycle < $i_0) {
                $cycle = $index[$iCycle];
                $cubieCenter = csm_Arrays_clamp($cycle.data[0], 1, $n);
                while (true) {
                    $helperCycle = $cycle.data;
                    if ($helperCycle.length == 1)
                        break;
                    if ($flipPair === null) {
                        $iHelperCycleMaybe = $iCycle + 1 | 0;
                        b: {
                            while (true) {
                                if ($iHelperCycleMaybe >= $i_0) {
                                    $iHelperCycleMaybe = (-1);
                                    break b;
                                }
                                if ($index[$iHelperCycleMaybe].data.length != 1 && !csm_NdSolve$Utils_areOnSameCubie($n, $index[$iHelperCycleMaybe].data[0], $helperCycle[0]))
                                    break;
                                $iHelperCycleMaybe = $iHelperCycleMaybe + 1 | 0;
                            }
                        }
                        if ($iHelperCycleMaybe == (-1)) {
                            $toAxis = 1;
                            while (true) {
                                $flipPair = $cubieCenter.data;
                                if ($flipPair[0])
                                    break;
                                if ($flipPair[$toAxis])
                                    break;
                                $toAxis = $toAxis + 1 | 0;
                            }
                            $flipPair = $rt_wrapArray($rt_arraycls($rt_intcls), [csm_NdSolve$PuzzleManipulation_rot90index($n, 0, $toAxis, $helperCycle[0]), csm_NdSolve$PuzzleManipulation_rot90index($n, 0, $toAxis, $helperCycle[1])]);
                        } else {
                            $helperCycle_0 = $index[$iHelperCycleMaybe];
                            $twirlPair = $helperCycle_0.data;
                            ju_ArrayList_add($flipPairs, $rt_wrapArray($rt_arraycls($rt_arraycls($rt_intcls)), [$rt_wrapArray($rt_arraycls($rt_intcls), [$helperCycle[0], $helperCycle[1]]), $rt_wrapArray($rt_arraycls($rt_intcls), [$twirlPair[0], $twirlPair[1]])]));
                            $cycle = csm_Arrays_delete($cycle, 1);
                            $index[$iHelperCycleMaybe] = csm_Arrays_delete($helperCycle_0, 1);
                        }
                        continue;
                    }
                    ju_ArrayList_add($flipPairs, $rt_wrapArray($rt_arraycls($rt_arraycls($rt_intcls)), [$rt_wrapArray($rt_arraycls($rt_intcls), [$helperCycle[0], $helperCycle[1]]), $flipPair]));
                    $cycle = csm_Arrays_delete($cycle, 1);
                }
                $iCycle = $iCycle + 1 | 0;
            }
            if ($isKStickerCubieSticker >= 0) {
                $puzzleIndices = jl_System_out();
                $twirlPairs = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(159)), csm_Arrays_toString($flipPairs)));
                otcic_JsConsolePrintStream_println($puzzleIndices, $twirlPairs);
            }
            $nFlipPairs = ju_ArrayList_size($flipPairs);
            $i_0 = 0;
            while ($i_0 < $nFlipPairs) {
                $flipPair = (ju_ArrayList_get($flipPairs, $i_0)).data;
                $puzzleIndices = csm_NdSolve$SolveStuff_flip_two_noncorner_cubies_COORDS($k, $n, $d, csm_NdSolve$Utils_indexsToCoordss($n, $flipPair[0]), csm_NdSolve$Utils_indexsToCoordss($n, $flipPair[1]), $debugLevel);
                ju_AbstractCollection_addAll($solution, $puzzleIndices);
                $i_0 = $i_0 + 1 | 0;
            }
        } else {
            csm_NdSolve_access$000(!$iCycle ? 1 : 0);
            $iCycle = 0;
            while ($iCycle < $i_0) {
                c: {
                    if (!($index[$iCycle].data.length % 2 | 0)) {
                        $jCycle = $iCycle + 1 | 0;
                        while (true) {
                            if ($jCycle >= $i_0)
                                break c;
                            if (!($index[$jCycle].data.length % 2 | 0) && csm_NdSolve$Utils_areOnSameCubie($n, $index[$iCycle].data[0], $index[$jCycle].data[0]))
                                break;
                            $jCycle = $jCycle + 1 | 0;
                        }
                        $index[$iCycle] = csm_Arrays_append($index[$iCycle], $index[$jCycle].data[0]);
                        $index[$jCycle] = csm_Arrays_insert($index[$jCycle], 1, $index[$iCycle].data[0]);
                    }
                }
                csm_NdSolve_access$000(($index[$iCycle].data.length % 2 | 0) == 1 ? 1 : 0);
                $iCycle = $iCycle + 1 | 0;
            }
            $twirlPairs = ju_ArrayList__init_();
            $happyHelperTwirl = null;
            $happyHelperUnTwirl = null;
            $timesHappyHelperTwirlHelped = 0;
            $iCycle = 0;
            $jCycle = $rt_compare($d, 3);
            $nFlipPairs = $rt_compare($d, 4);
            $cycle = $happyHelperTwirl;
            $cubieCenter = $happyHelperUnTwirl;
            while ($iCycle < $i_0) {
                $cycle_0 = $index[$iCycle];
                $cubieCenter_0 = csm_Arrays_clamp($cycle_0.data[0], 1, $n);
                while (true) {
                    $flipPair = $cycle_0.data;
                    $iHelperCycle = $flipPair.length;
                    if ($iHelperCycle == 1)
                        break;
                    csm_NdSolve_access$000($iHelperCycle >= 3 ? 1 : 0);
                    if ($cycle === null) {
                        $iHelperCycleMaybe = $iCycle + 1 | 0;
                        d: {
                            while (true) {
                                if ($iHelperCycleMaybe >= $i_0) {
                                    $iHelperCycleMaybe = (-1);
                                    break d;
                                }
                                if ($index[$iHelperCycleMaybe].data.length != 1 && !csm_NdSolve$Utils_areOnSameCubie($n, $index[$iHelperCycleMaybe].data[0], $flipPair[0]))
                                    break;
                                $iHelperCycleMaybe = $iHelperCycleMaybe + 1 | 0;
                            }
                        }
                        if ($iHelperCycleMaybe != (-1)) {
                            $helperCycle = $index[$iHelperCycleMaybe];
                            $B = $helperCycle.data;
                            $abc = $rt_wrapArray($rt_arraycls($rt_intcls), [$flipPair[0], $flipPair[1], $flipPair[2]]);
                            $hij = $rt_wrapArray($rt_arraycls($rt_intcls), [$B[0], $B[1], $B[2]]);
                            $jih = $rt_wrapArray($rt_arraycls($rt_intcls), [$B[2], $B[1], $B[0]]);
                            $abc_isSameOrientationAs_hij = csm_NdSolve$SolveStuff_find_rotation_sequence_taking_these_coords_to_those_coords(csm_NdSolve$Utils_indexsToCoordss($n, $abc), csm_NdSolve$Utils_indexsToCoordss($n, $hij), 1, $debugLevel) !== null ? 1 : 0;
                            $abc_isSameOrientationAs_jih = csm_NdSolve$SolveStuff_find_rotation_sequence_taking_these_coords_to_those_coords(csm_NdSolve$Utils_indexsToCoordss($n, $abc), csm_NdSolve$Utils_indexsToCoordss($n, $jih), 1, $debugLevel) !== null ? 1 : 0;
                            if ($jCycle && $nFlipPairs)
                                csm_NdSolve_access$000($abc_isSameOrientationAs_hij && $abc_isSameOrientationAs_jih ? 1 : 0);
                            else
                                csm_NdSolve_access$000($abc_isSameOrientationAs_hij != $abc_isSameOrientationAs_jih ? 1 : 0);
                            if (!$abc_isSameOrientationAs_jih) {
                                ju_ArrayList_add($twirlPairs, $rt_wrapArray($rt_arraycls($rt_arraycls($rt_intcls)), [$abc, $jih]));
                                $cycle_0 = csm_Arrays_deleteRange($cycle_0, 1, 2);
                                $temp = $B[1];
                                $B[1] = $B[2];
                                $B[2] = $temp;
                            } else {
                                ju_ArrayList_add($twirlPairs, $rt_wrapArray($rt_arraycls($rt_arraycls($rt_intcls)), [$abc, $hij]));
                                $cycle_0 = csm_Arrays_deleteRange($cycle_0, 1, 2);
                                $helperCycle = csm_Arrays_deleteRange($helperCycle, 1, 2);
                            }
                            $index[$iHelperCycleMaybe] = $helperCycle;
                        } else {
                            $toAxis = 1;
                            while (true) {
                                $helperCycle = $cubieCenter_0.data;
                                if ($helperCycle[0])
                                    break;
                                if ($helperCycle[$toAxis])
                                    break;
                                $toAxis = $toAxis + 1 | 0;
                            }
                            $cycle = $rt_createArray($rt_arraycls($rt_intcls), 3);
                            $abc = $cycle.data;
                            $abc[0] = csm_NdSolve$PuzzleManipulation_rot90index($n, 0, $toAxis, $flipPair[0]);
                            $abc[1] = csm_NdSolve$PuzzleManipulation_rot90index($n, 0, $toAxis, $flipPair[1]);
                            $abc[2] = csm_NdSolve$PuzzleManipulation_rot90index($n, 0, $toAxis, $flipPair[2]);
                            $cubieCenter = $rt_wrapArray($rt_arraycls($rt_intcls), [$abc[2], $abc[1], $abc[0]]);
                        }
                        continue;
                    }
                    $abc = $rt_wrapArray($rt_arraycls($rt_intcls), [$flipPair[0], $flipPair[1], $flipPair[2]]);
                    $cycleIsSameOrientationAsHappyHelperTwirl = csm_NdSolve$SolveStuff_find_rotation_sequence_taking_these_coords_to_those_coords(csm_NdSolve$Utils_indexsToCoordss($n, $abc), csm_NdSolve$Utils_indexsToCoordss($n, $cycle), 1, $debugLevel) !== null ? 1 : 0;
                    $cycleIsSameOrientationAsHappyHelperUnTwirl = csm_NdSolve$SolveStuff_find_rotation_sequence_taking_these_coords_to_those_coords(csm_NdSolve$Utils_indexsToCoordss($n, $abc), csm_NdSolve$Utils_indexsToCoordss($n, $cubieCenter), 1, $debugLevel) !== null ? 1 : 0;
                    if ($jCycle && $nFlipPairs)
                        csm_NdSolve_access$000($cycleIsSameOrientationAsHappyHelperTwirl && $cycleIsSameOrientationAsHappyHelperUnTwirl ? 1 : 0);
                    else
                        csm_NdSolve_access$000($cycleIsSameOrientationAsHappyHelperTwirl != $cycleIsSameOrientationAsHappyHelperUnTwirl ? 1 : 0);
                    if ($cycleIsSameOrientationAsHappyHelperTwirl) {
                        $timesHappyHelperTwirlHelped = $timesHappyHelperTwirlHelped + (-1) | 0;
                        $helperCycle = $cubieCenter;
                    } else {
                        $timesHappyHelperTwirlHelped = $timesHappyHelperTwirlHelped + 1 | 0;
                        $helperCycle = $cycle;
                    }
                    $abc = $rt_createArray($rt_arraycls($rt_arraycls($rt_intcls)), 2);
                    $cycles = $abc.data;
                    $cycles[0] = $rt_wrapArray($rt_arraycls($rt_intcls), [$flipPair[0], $flipPair[1], $flipPair[2]]);
                    $cycles[1] = $helperCycle;
                    ju_ArrayList_add($twirlPairs, $abc);
                    $cycle_0 = csm_Arrays_deleteRange($cycle_0, 1, 2);
                }
                $iCycle = $iCycle + 1 | 0;
            }
            $iCycle = $timesHappyHelperTwirlHelped % 3 | 0;
            if ($iCycle) {
                csm_NdSolve_access$000($d >= 5 ? 1 : 0);
                if ((($iCycle + 3 | 0) % 3 | 0) != 1) {
                    $flipPair = $cubieCenter;
                    $cubieCenter = $cycle;
                    $cycle = $flipPair;
                }
                $flipPair = $cubieCenter.data;
                $otherTwirl = $rt_createArray($rt_arraycls($rt_intcls), 3);
                $abc = $otherTwirl.data;
                $abc[0] = csm_NdSolve$Utils_coordsToIndex($n, csm_Arrays_minus0(csm_NdSolve$Utils_indexToCoords($n, $flipPair[0])));
                $abc[1] = csm_NdSolve$Utils_coordsToIndex($n, csm_Arrays_minus0(csm_NdSolve$Utils_indexToCoords($n, $flipPair[1])));
                $abc[2] = csm_NdSolve$Utils_coordsToIndex($n, csm_Arrays_minus0(csm_NdSolve$Utils_indexToCoords($n, $flipPair[2])));
                $otherUnTwirl = $rt_wrapArray($rt_arraycls($rt_intcls), [$abc[2], $abc[1], $abc[0]]);
                ju_ArrayList_add($twirlPairs, $rt_wrapArray($rt_arraycls($rt_arraycls($rt_intcls)), [$cycle, $otherTwirl]));
                ju_ArrayList_add($twirlPairs, $rt_wrapArray($rt_arraycls($rt_arraycls($rt_intcls)), [$cycle, $otherUnTwirl]));
            }
            if ($isKStickerCubieSticker >= 0) {
                $puzzleIndices = jl_System_out();
                $happyHelperTwirl = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(160)), csm_Arrays_toString($twirlPairs)));
                otcic_JsConsolePrintStream_println($puzzleIndices, $happyHelperTwirl);
            }
            $nTwirlPairs = ju_ArrayList_size($twirlPairs);
            $i_0 = 0;
            while (true) {
                if ($i_0 >= $nTwirlPairs)
                    break a;
                $flipPair = (ju_ArrayList_get($twirlPairs, $i_0)).data;
                $happyHelperTwirl = csm_NdSolve$SolveStuff_twirl_two_corner_cubies_COORDS($n, $d, csm_NdSolve$Utils_indexsToCoordss($n, $flipPair[0]), csm_NdSolve$Utils_indexsToCoordss($n, $flipPair[1]), $debugLevel);
                ju_AbstractCollection_addAll($solution, $happyHelperTwirl);
                $i_0 = $i_0 + 1 | 0;
            }
        }
    }
    if ($isKStickerCubieSticker >= 0) {
        $puzzleIndices = jl_System_out();
        $twirlPairs = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(116)), csm_Arrays_toString($solution)));
        otcic_JsConsolePrintStream_println($puzzleIndices, $twirlPairs);
    }
    if (var$6 >= 0) {
        $puzzleIndices = jl_System_out();
        $twirlPairs = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(161)), $k), $rt_s(110)));
        otcic_JsConsolePrintStream_println($puzzleIndices, $twirlPairs);
    }
    return $solution;
},
csm_NdSolve$SolveStuff_flip_two_noncorner_cubies_COORDS = ($k, $n, $d, $A, $B, $debugLevel) => {
    let var$7, var$8, var$9, var$10, $solution, var$12, $foo, $unfoo, $A1, $B1, $AcubieCenter, $BcubieCenter, $toI_and_I, $toI, $bar, $A2, $I, $B2, $cubieCenters_INDICES, $fromI;
    var$7 = $rt_compare($debugLevel, 2);
    if (var$7 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(162));
    var$8 = $rt_compare($debugLevel, 3);
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$10);
        jl_AbstractStringBuilder_append(var$10, $rt_s(163));
        jl_AbstractStringBuilder_append(var$10, csm_Arrays_toString($A));
        jl_AbstractStringBuilder_append(var$10, $rt_s(164));
        jl_AbstractStringBuilder_append(var$10, csm_Arrays_toString($B));
        var$10 = jl_AbstractStringBuilder_toString(var$10);
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    $solution = ju_ArrayList__init_();
    var$12 = $rt_compare($k, 2);
    if (var$12) {
        csm_NdSolve_access$000($k >= 3 && $k <= ($d - 1 | 0) ? 1 : 0);
        if (var$8 >= 0) {
            var$10 = jl_System_out();
            var$9 = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_(var$9);
            jl_AbstractStringBuilder_append(var$9, $rt_s(163));
            jl_AbstractStringBuilder_append(var$9, csm_Arrays_toString($A));
            jl_AbstractStringBuilder_append(var$9, $rt_s(164));
            jl_AbstractStringBuilder_append(var$9, csm_Arrays_toString($B));
            var$9 = jl_AbstractStringBuilder_toString(var$9);
            otcic_JsConsolePrintStream_println(var$10, var$9);
        }
        $foo = (csm_NdSolve$SolveStuff_flatten_flipPair_or_twirlPair_COORDS($k, $n, $d, $A, $B, $debugLevel)).data[0];
        $unfoo = csm_NdSolve$PuzzleManipulation_reverseMoves($foo);
        $A1 = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $foo, $A);
        $B1 = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $foo, $B);
        csm_NdSolve_access$000(var$12 > 0 ? 1 : 0);
        var$12 = 0;
        while (true) {
            $AcubieCenter = $A1.data;
            if (!$AcubieCenter[0].data[var$12])
                break;
            var$12 = var$12 + 1 | 0;
        }
        $BcubieCenter = $B1.data;
        $toI_and_I = $A.data;
        $toI = $B.data;
        $bar = csm_NdSolve$SolveStuff_flip_two_canonical_kslabs($d - $k | 0, $n, $d, $A1, $B1, var$12, $debugLevel);
        csm_Arrays_addAll($solution, $foo);
        csm_Arrays_addAll($solution, $bar);
        csm_Arrays_addAll($solution, $unfoo);
        $A2 = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $bar, $A1);
        $I = $A2.data;
        $B2 = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $bar, $B1);
        $cubieCenters_INDICES = $B2.data;
        csm_NdSolve_access$000(csm_Arrays_equals($AcubieCenter[0], $I[1]));
        csm_NdSolve_access$000(csm_Arrays_equals($AcubieCenter[1], $I[0]));
        csm_NdSolve_access$000(csm_Arrays_equals($BcubieCenter[0], $cubieCenters_INDICES[1]));
        csm_NdSolve_access$000(csm_Arrays_equals($BcubieCenter[1], $cubieCenters_INDICES[0]));
        $A = (csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $unfoo, $A2)).data;
        $BcubieCenter = (csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $unfoo, $B2)).data;
        csm_NdSolve_access$000(csm_Arrays_equals($A[0], $toI_and_I[1]));
        csm_NdSolve_access$000(csm_Arrays_equals($A[1], $toI_and_I[0]));
        csm_NdSolve_access$000(csm_Arrays_equals($BcubieCenter[0], $toI[1]));
        csm_NdSolve_access$000(csm_Arrays_equals($BcubieCenter[1], $toI[0]));
    } else {
        $A = $A.data;
        $B = $B.data;
        $A = $A[0];
        $k = $n - 1 | 0;
        var$12 =  -$k | 0;
        $AcubieCenter = csm_Arrays_clamp($A, var$12, $k);
        $A = (csm_NdSolve$SolveStuff_take_two_ksticker_cubies_to_I_INDICES(2, $n, $d, $rt_wrapArray($rt_arraycls($rt_intcls), [csm_NdSolve$Utils_coordsToIndex($n, $AcubieCenter), csm_NdSolve$Utils_coordsToIndex($n, csm_Arrays_clamp($B[0], var$12, $k))]), $debugLevel)).data;
        $toI = $A[0];
        $I = $A[1];
        $fromI = csm_NdSolve$PuzzleManipulation_reverseMoves($toI);
        csm_Arrays_addAll($solution, $toI);
        csm_Arrays_addAll($solution, csm_NdSolve$SolveStuff_flip_I_of_2sticker_cubies_INDICES($n, $d, $I, $debugLevel));
        csm_Arrays_addAll($solution, $fromI);
    }
    if (var$8 >= 0) {
        var$10 = jl_System_out();
        var$9 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$9);
        jl_AbstractStringBuilder_append(var$9, $rt_s(114));
        jl_AbstractStringBuilder_append(var$9, csm_Arrays_toString($solution));
        var$9 = jl_AbstractStringBuilder_toString(var$9);
        otcic_JsConsolePrintStream_println(var$10, var$9);
    }
    if (var$7 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(165));
    return $solution;
};
let csm_NdSolve$SolveStuff_flip_two_canonical_kslabs = ($k, $n, $d, $a, $b, $originalAxisThatWasZero, $debugLevel) => {
    let var$8, var$9, var$10, var$11, var$12, var$13, $bCenter, $extrusionAxisMaybe, $abcSign, $aCenter, $nIndicesDifferent, $bFaceAxis, $IfaceAxis, $IfaceSign, $UfaceAxis, $UfaceSign, $FfaceAxis, $FfaceSign, $DfaceSign, var$27, $foo, $bar, $baz, $unfoo, $unbar, $solution, $c, $bFaceSign, $fromAxis, $toAxisMaybe, $twist90, $twist180, $bMoved, $aFaceAxis, $A, $aFaceSign, $otherFaceAxis, $zeroFaceAxis, $C;
    var$8 = $rt_compare($debugLevel, 2);
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(166)), $k), $rt_s(123)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    var$11 = $rt_compare($debugLevel, 3);
    if (var$11 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(167)), csm_Arrays_toString($a)), $rt_s(168)), csm_Arrays_toString($b)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    var$12 = $b.data;
    var$13 = $a.data;
    $bCenter = var$13[0];
    $extrusionAxisMaybe = $n - 1 | 0;
    $abcSign =  -$extrusionAxisMaybe | 0;
    $aCenter = csm_Arrays_clamp($bCenter, $abcSign, $extrusionAxisMaybe);
    $bCenter = csm_Arrays_clamp(var$12[0], $abcSign, $extrusionAxisMaybe);
    if (var$11 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(169)), csm_Arrays_toString($aCenter)), $rt_s(170)), csm_Arrays_toString($bCenter)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    $nIndicesDifferent = csm_Arrays_nIndicesDifferent($aCenter, $bCenter);
    $bFaceAxis = $rt_compare($nIndicesDifferent, 1);
    csm_NdSolve_access$000($bFaceAxis && $nIndicesDifferent != 2 ? 0 : 1);
    $nIndicesDifferent = $rt_compare($k, $d - 3 | 0);
    csm_NdSolve_access$000($nIndicesDifferent <= 0 ? 1 : 0);
    if (!$nIndicesDifferent) {
        if (!$bFaceAxis) {
            if (var$8 >= 0)
                otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(171));
            $IfaceAxis = 0;
            $bFaceAxis = $n + 1 | 0;
            while (true) {
                $a = $aCenter.data;
                if ($a[$IfaceAxis]) {
                    $b = $bCenter.data;
                    if ($a[$IfaceAxis] == $b[$IfaceAxis] && jl_Math_abs(var$13[0].data[$IfaceAxis]) != $bFaceAxis && jl_Math_abs(var$13[1].data[$IfaceAxis]) != $bFaceAxis && jl_Math_abs(var$12[0].data[$IfaceAxis]) != $bFaceAxis && jl_Math_abs(var$12[1].data[$IfaceAxis]) != $bFaceAxis)
                        break;
                }
                $IfaceAxis = $IfaceAxis + 1 | 0;
            }
            $IfaceSign = $a[$IfaceAxis] < 0 ? (-1) : 1;
            $UfaceAxis = 0;
            while (!($UfaceAxis != $IfaceAxis && $a[$UfaceAxis] && $a[$UfaceAxis] == $b[$UfaceAxis])) {
                $UfaceAxis = $UfaceAxis + 1 | 0;
            }
            $UfaceSign = $a[$UfaceAxis] < 0 ? (-1) : 1;
            $FfaceAxis = 0;
            while (!($FfaceAxis != $IfaceAxis && $FfaceAxis != $UfaceAxis && $a[$FfaceAxis])) {
                $FfaceAxis = $FfaceAxis + 1 | 0;
            }
            $FfaceSign = $a[$FfaceAxis] < 0 ? (-1) : 1;
            csm_NdSolve_access$000($originalAxisThatWasZero != $IfaceAxis ? 1 : 0);
            csm_NdSolve_access$000($originalAxisThatWasZero != $UfaceAxis ? 1 : 0);
            csm_NdSolve_access$000($originalAxisThatWasZero != $FfaceAxis ? 1 : 0);
            $DfaceSign =  -$UfaceSign | 0;
            if ($debugLevel >= 4) {
                var$9 = jl_System_out();
                var$10 = jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(172));
                var$27 = $IfaceSign < 0 ? $rt_s(173) : $rt_s(174);
                var$10 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(var$10, var$27), $IfaceAxis));
                otcic_JsConsolePrintStream_println(var$9, var$10);
                var$9 = jl_System_out();
                var$10 = jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(175));
                var$27 = $UfaceSign < 0 ? $rt_s(173) : $rt_s(174);
                var$10 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(var$10, var$27), $UfaceAxis));
                otcic_JsConsolePrintStream_println(var$9, var$10);
                var$9 = jl_System_out();
                var$10 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(176)), $FfaceSign < 0 ? $rt_s(173) : $rt_s(174)), $FfaceAxis));
                otcic_JsConsolePrintStream_println(var$9, var$10);
                var$9 = jl_System_out();
                var$10 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(177)), $rt_s(174)), $originalAxisThatWasZero));
                otcic_JsConsolePrintStream_println(var$9, var$10);
            }
            $foo = $rt_createArray($rt_arraycls($rt_intcls), 1);
            $foo.data[0] = csm_NdSolve$PuzzleManipulation_makeTwist90($FfaceAxis, $FfaceSign, $UfaceAxis, $UfaceSign, $IfaceAxis, $IfaceSign, 1);
            $bar = $rt_wrapArray($rt_arraycls($rt_intcls), [csm_NdSolve$PuzzleManipulation_makeTwist90($UfaceAxis, $DfaceSign, $IfaceAxis, $IfaceSign, $originalAxisThatWasZero, 1, 1), csm_NdSolve$PuzzleManipulation_makeTwist90($UfaceAxis, $DfaceSign, $FfaceAxis, $FfaceSign, $IfaceAxis, $IfaceSign, 1), csm_NdSolve$PuzzleManipulation_makeTwist90($UfaceAxis, $DfaceSign, $originalAxisThatWasZero, 1, $FfaceAxis, $FfaceSign, 1)]);
            $baz = $rt_wrapArray($rt_arraycls($rt_intcls), [csm_NdSolve$PuzzleManipulation_makeTwist90($UfaceAxis, $UfaceSign, $FfaceAxis, $FfaceSign, $originalAxisThatWasZero, 1, 1), csm_NdSolve$PuzzleManipulation_makeTwist90($UfaceAxis, $UfaceSign, $FfaceAxis, $FfaceSign, $originalAxisThatWasZero, 1, 1)]);
            $unfoo = csm_NdSolve$PuzzleManipulation_reverseMoves($foo);
            $unbar = csm_NdSolve$PuzzleManipulation_reverseMoves($bar);
            $solution = csm_Arrays_concat0($rt_wrapArray($rt_arraycls($rt_arraycls($rt_intcls)), [$foo, $bar, $unfoo, $baz, $foo, $unbar, $unfoo, csm_NdSolve$PuzzleManipulation_reverseMoves($baz)]));
        } else {
            if (var$8 >= 0)
                otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(178));
            csm_NdSolve_access$000($d > 4 ? 1 : 0);
            $bFaceAxis = 0;
            while (true) {
                $c = $aCenter.data;
                $foo = $bCenter.data;
                if ($foo[$bFaceAxis] != $c[$bFaceAxis])
                    break;
                $bFaceAxis = $bFaceAxis + 1 | 0;
            }
            $bFaceSign = $foo[$bFaceAxis] < 0 ? (-1) : 1;
            $fromAxis = 0;
            while (true) {
                if ($fromAxis != $bFaceAxis) {
                    if (var$12[0].data[$fromAxis] - $foo[$fromAxis] | 0)
                        break;
                    if (var$12[1].data[$fromAxis] - $foo[$fromAxis] | 0)
                        break;
                }
                $fromAxis = $fromAxis + 1 | 0;
            }
            $toAxisMaybe = 0;
            a: {
                while (true) {
                    if ($toAxisMaybe >= $d) {
                        $toAxisMaybe = (-1);
                        break a;
                    }
                    if (!var$13[0].data[$toAxisMaybe] && !var$13[1].data[$toAxisMaybe] && !var$12[0].data[$toAxisMaybe] && !var$12[1].data[$toAxisMaybe])
                        break;
                    $toAxisMaybe = $toAxisMaybe + 1 | 0;
                }
            }
            csm_NdSolve_access$000($toAxisMaybe != (-1) ? 1 : 0);
            $twist90 = $rt_createIntArrayFromData([$bFaceAxis, $bFaceSign, $fromAxis, $toAxisMaybe, 1]);
            $twist180 = $rt_wrapArray($rt_arraycls($rt_intcls), [$twist90, $twist90]);
            $bMoved = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $twist180, $b);
            csm_NdSolve_access$000(csm_Arrays_nIndicesDifferent($aCenter, csm_Arrays_clamp($bMoved.data[0], $abcSign, $extrusionAxisMaybe)) == 1 ? 1 : 0);
            $solution = csm_Arrays_concat3($twist180, csm_NdSolve$SolveStuff_flip_two_canonical_kslabs($k, $n, $d, $a, $bMoved, $originalAxisThatWasZero, $debugLevel), $twist180);
        }
    } else {
        if (var$8 >= 0) {
            var$9 = jl_System_out();
            var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(179)), !$bFaceAxis ? $rt_s(180) : $rt_s(181)));
            otcic_JsConsolePrintStream_println(var$9, var$10);
        }
        $extrusionAxisMaybe = 0;
        b: {
            while (true) {
                if ($extrusionAxisMaybe >= $d) {
                    $extrusionAxisMaybe = (-1);
                    break b;
                }
                if (var$13[0].data[$extrusionAxisMaybe] && var$13[0].data[$extrusionAxisMaybe] == var$13[1].data[$extrusionAxisMaybe] && var$13[0].data[$extrusionAxisMaybe] == var$12[0].data[$extrusionAxisMaybe] && var$13[0].data[$extrusionAxisMaybe] == var$12[1].data[$extrusionAxisMaybe])
                    break;
                $extrusionAxisMaybe = $extrusionAxisMaybe + 1 | 0;
            }
        }
        csm_NdSolve_access$000($extrusionAxisMaybe != (-1) ? 1 : 0);
        $abcSign = var$13[0].data[$extrusionAxisMaybe] < 0 ? (-1) : 1;
        $aFaceAxis = 0;
        while (true) {
            $c = $aCenter.data;
            if ($c[$aFaceAxis]) {
                $A = $bCenter.data;
                if ($c[$aFaceAxis] == ( -$A[$aFaceAxis] | 0))
                    break;
            }
            $aFaceAxis = $aFaceAxis + 1 | 0;
        }
        $aFaceSign = $c[$aFaceAxis] < 0 ? (-1) : 1;
        $foo = $rt_createArray($rt_arraycls($rt_intcls), 0);
        if (!$bFaceAxis) {
            $otherFaceAxis = 0;
            while (true) {
                if ($otherFaceAxis != $aFaceAxis) {
                    if (var$12[0].data[$otherFaceAxis] - $A[$otherFaceAxis] | 0)
                        break;
                    if (var$12[1].data[$otherFaceAxis] - $A[$otherFaceAxis] | 0)
                        break;
                }
                $otherFaceAxis = $otherFaceAxis + 1 | 0;
            }
            $zeroFaceAxis = 0;
            while ($A[$zeroFaceAxis]) {
                $zeroFaceAxis = $zeroFaceAxis + 1 | 0;
            }
            $twist90 = csm_NdSolve$PuzzleManipulation_makeTwist90($aFaceAxis,  -$aFaceSign | 0, $otherFaceAxis, 1, $zeroFaceAxis, 1, 1);
            $foo = $rt_wrapArray($rt_arraycls($rt_intcls), [$twist90, $twist90]);
            $b = csm_Arrays_deepCopy($b);
            $bCenter = $b.data;
            $C = $bCenter[0].data;
            $C[$otherFaceAxis] = $C[$otherFaceAxis] * (-1) | 0;
            $bCenter = $bCenter[1].data;
            $bCenter[$otherFaceAxis] = $bCenter[$otherFaceAxis] * (-1) | 0;
            $A[$otherFaceAxis] = $A[$otherFaceAxis] * (-1) | 0;
            if (var$11 >= 0) {
                var$10 = jl_System_out();
                var$9 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(182)), csm_Arrays_toString($b)));
                otcic_JsConsolePrintStream_println(var$10, var$9);
            }
        }
        $bFaceAxis = 0;
        while (!($bFaceAxis != $aFaceAxis && $A[$bFaceAxis] && $A[$bFaceAxis] == ( -$c[$bFaceAxis] | 0))) {
            $bFaceAxis = $bFaceAxis + 1 | 0;
        }
        $bFaceSign = $A[$bFaceAxis] < 0 ? (-1) : 1;
        $c = csm_Arrays_deepCopy($b);
        $bCenter = $c.data;
        $A = $bCenter[0].data;
        $A[$bFaceAxis] = $A[$bFaceAxis] * (-1) | 0;
        $bCenter = $bCenter[1].data;
        $bCenter[$bFaceAxis] = $bCenter[$bFaceAxis] * (-1) | 0;
        $A = csm_Arrays_deepCopy($a);
        $a = $A.data;
        $bCenter = $a[0].data;
        $a[1].data[$extrusionAxisMaybe] = 0;
        $bCenter[$extrusionAxisMaybe] = 0;
        $C = csm_Arrays_deepCopy($c);
        $a = $C.data;
        $bCenter = $a[0].data;
        $a[1].data[$extrusionAxisMaybe] = 0;
        $bCenter[$extrusionAxisMaybe] = 0;
        $a = (csm_Arrays_deepCopy($b)).data;
        $b = $a[0].data;
        $a[1].data[$extrusionAxisMaybe] = 0;
        $b[$extrusionAxisMaybe] = 0;
        $bar = csm_NdSolve$SolveStuff_flip_two_canonical_kslabs($k + 1 | 0, $n, $d, $A, $C, $originalAxisThatWasZero, $debugLevel);
        $baz = $rt_createArray($rt_arraycls($rt_intcls), 1);
        $baz.data[0] = csm_NdSolve$PuzzleManipulation_makeTwist90($extrusionAxisMaybe, $abcSign, $aFaceAxis,  -$aFaceSign | 0, $bFaceAxis,  -$bFaceSign | 0, 1);
        $solution = csm_Arrays_concat0($rt_wrapArray($rt_arraycls($rt_arraycls($rt_intcls)), [$foo, $bar, $baz, csm_NdSolve$PuzzleManipulation_reverseMoves($bar), csm_NdSolve$PuzzleManipulation_reverseMoves($baz), csm_NdSolve$PuzzleManipulation_reverseMoves($foo)]));
    }
    if (var$11 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(183)), csm_Arrays_toString($solution)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $solution, var$13[0]), var$13[1]));
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $solution, var$13[1]), var$13[0]));
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $solution, var$12[0]), var$12[1]));
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $solution, var$12[1]), var$12[0]));
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(184)), $k), $rt_s(123)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    return $solution;
},
csm_NdSolve$SolveStuff_flip_I_of_2sticker_cubies_INDICES = ($n, $d, $ItoFlip, $debugLevel) => {
    let var$5, var$6, var$7, $a, $b, $UfaceAxis, $U, $UfaceSign, $FfaceAxis, $FfaceSign, $RfaceAxis, $F, $R, $F_, $R_, $U_, $B, $D, $B_, $solution;
    var$5 = $rt_compare($debugLevel, 2);
    if (var$5 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(185));
    $debugLevel = $rt_compare($debugLevel, 3);
    if ($debugLevel >= 0) {
        var$6 = jl_System_out();
        var$7 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$7);
        jl_AbstractStringBuilder_append(var$7, $rt_s(186));
        jl_AbstractStringBuilder_append(var$7, csm_Arrays_toString($ItoFlip));
        var$7 = jl_AbstractStringBuilder_toString(var$7);
        otcic_JsConsolePrintStream_println(var$6, var$7);
    }
    $ItoFlip = $ItoFlip.data;
    $a = csm_NdSolve$Utils_indexToCoords($n, $ItoFlip[0]);
    $b = csm_NdSolve$Utils_indexToCoords($n, $ItoFlip[1]);
    csm_NdSolve_access$000(csm_Arrays_normSqrd($a) == csm_Arrays_normSqrd($b) ? 1 : 0);
    $UfaceAxis = 0;
    while (true) {
        $ItoFlip = $a.data;
        if ($ItoFlip[$UfaceAxis]) {
            $U = $b.data;
            if ($ItoFlip[$UfaceAxis] == $U[$UfaceAxis])
                break;
        }
        $UfaceAxis = $UfaceAxis + 1 | 0;
    }
    $UfaceSign = $ItoFlip[$UfaceAxis] < 0 ? (-1) : 1;
    $FfaceAxis = 0;
    while ($ItoFlip[$FfaceAxis] == $U[$FfaceAxis]) {
        $FfaceAxis = $FfaceAxis + 1 | 0;
    }
    $FfaceSign = $ItoFlip[$FfaceAxis] < 0 ? (-1) : 1;
    $RfaceAxis = 0;
    while (!($RfaceAxis != $UfaceAxis && $RfaceAxis != $FfaceAxis)) {
        $RfaceAxis = $RfaceAxis + 1 | 0;
    }
    $F = csm_NdSolve$PuzzleManipulation_makeTwist90($FfaceAxis, $FfaceSign, $UfaceAxis, $UfaceSign, $RfaceAxis, 1, 1);
    $R = csm_NdSolve$PuzzleManipulation_makeTwist90($RfaceAxis, 1, $FfaceAxis, $FfaceSign, $UfaceAxis, $UfaceSign, 1);
    $U = csm_NdSolve$PuzzleManipulation_makeTwist90($UfaceAxis, $UfaceSign, $RfaceAxis, 1, $FfaceAxis, $FfaceSign, 1);
    $F_ = csm_NdSolve$PuzzleManipulation_reverseMove($F);
    $R_ = csm_NdSolve$PuzzleManipulation_reverseMove($R);
    $U_ = csm_NdSolve$PuzzleManipulation_reverseMove($U);
    $B = csm_Arrays_copy($F_);
    $ItoFlip = $B.data;
    $ItoFlip[1] = $ItoFlip[1] * (-1) | 0;
    $D = csm_Arrays_copy($U_);
    $ItoFlip = $D.data;
    $ItoFlip[1] = $ItoFlip[1] * (-1) | 0;
    $ItoFlip = (csm_Arrays_copy($R_)).data;
    $ItoFlip[1] = $ItoFlip[1] * (-1) | 0;
    $B_ = csm_NdSolve$PuzzleManipulation_reverseMove($B);
    $solution = $rt_wrapArray($rt_arraycls($rt_intcls), [$F, $R, $R, $U, $D, $B, $B, $U, $U, $B_, $U, $B, $U, $B, $B, csm_NdSolve$PuzzleManipulation_reverseMove($D), $R_, $U_, $R_, $F_]);
    if ($debugLevel >= 0) {
        var$6 = jl_System_out();
        var$7 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$7);
        jl_AbstractStringBuilder_append(var$7, $rt_s(120));
        jl_AbstractStringBuilder_append(var$7, csm_Arrays_toString($solution));
        var$7 = jl_AbstractStringBuilder_toString(var$7);
        otcic_JsConsolePrintStream_println(var$6, var$7);
    }
    if (var$5 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(187));
    return $solution;
},
csm_NdSolve$SolveStuff_take_two_ksticker_cubies_to_I_INDICES = ($k, $n, $d, $twocubies, $debugLevel) => {
    let var$6, var$7, var$8, var$9, $solution_and_Ipair;
    var$6 = $rt_compare($debugLevel, 2);
    if (var$6 >= 0) {
        var$7 = jl_System_out();
        var$8 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$8);
        jl_AbstractStringBuilder_append(var$8, $rt_s(188));
        var$8 = jl_StringBuilder_append0(var$8, $k);
        jl_AbstractStringBuilder_append(var$8, $rt_s(189));
        var$9 = jl_AbstractStringBuilder_toString(var$8);
        otcic_JsConsolePrintStream_println(var$7, var$9);
    }
    $solution_and_Ipair = csm_NdSolve$SolveStuff_take_tricycle_to_L_of_ksticker_cubies_INDICES($k, $n, $d, $twocubies, $debugLevel);
    if ($debugLevel >= 3) {
        $twocubies = $solution_and_Ipair.data;
        var$8 = jl_System_out();
        var$9 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$9);
        jl_AbstractStringBuilder_append(var$9, $rt_s(130));
        jl_AbstractStringBuilder_append(var$9, csm_Arrays_toString($twocubies[0]));
        var$9 = jl_AbstractStringBuilder_toString(var$9);
        otcic_JsConsolePrintStream_println(var$8, var$9);
    }
    if (var$6 >= 0) {
        var$8 = jl_System_out();
        var$9 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$9);
        jl_AbstractStringBuilder_append(var$9, $rt_s(190));
        var$9 = jl_StringBuilder_append0(var$9, $k);
        jl_AbstractStringBuilder_append(var$9, $rt_s(189));
        var$9 = jl_AbstractStringBuilder_toString(var$9);
        otcic_JsConsolePrintStream_println(var$8, var$9);
    }
    return $solution_and_Ipair;
},
csm_NdSolve$SolveStuff_twirl_two_corner_cubies_COORDS = ($n, $d, $a, $b, $debugLevel) => {
    let var$6, var$7, $solution, var$9, $foo, var$11;
    var$6 = $rt_compare($debugLevel, 2);
    if (var$6 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(191));
    var$7 = $rt_compare($debugLevel, 3);
    if (var$7 >= 0) {
        $solution = jl_System_out();
        var$9 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$9);
        jl_AbstractStringBuilder_append(var$9, $rt_s(192));
        jl_AbstractStringBuilder_append(var$9, csm_Arrays_toString($a));
        jl_AbstractStringBuilder_append(var$9, $rt_s(168));
        jl_AbstractStringBuilder_append(var$9, csm_Arrays_toString($b));
        var$9 = jl_AbstractStringBuilder_toString(var$9);
        otcic_JsConsolePrintStream_println($solution, var$9);
    }
    $solution = ju_ArrayList__init_();
    $foo = (csm_NdSolve$SolveStuff_flatten_flipPair_or_twirlPair_COORDS($d, $n, $d, $a, $b, $debugLevel)).data[0];
    $a = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $foo, $a);
    $b = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $foo, $b);
    csm_Arrays_addAll($solution, $foo);
    csm_Arrays_addAll($solution, csm_NdSolve$SolveStuff_twirl_two_canonical_corner_kslabs_COORDS(0, $n, $d, $a, $b, $debugLevel));
    csm_Arrays_addAll($solution, csm_NdSolve$PuzzleManipulation_reverseMoves($foo));
    if (var$7 >= 0) {
        var$9 = jl_System_out();
        var$11 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$11);
        jl_AbstractStringBuilder_append(var$11, $rt_s(114));
        jl_AbstractStringBuilder_append(var$11, csm_Arrays_toString($solution));
        var$11 = jl_AbstractStringBuilder_toString(var$11);
        otcic_JsConsolePrintStream_println(var$9, var$11);
    }
    if (var$6 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(193));
    return $solution;
},
csm_NdSolve$SolveStuff_twirl_two_canonical_corner_kslabs_COORDS = ($k, $n, $d, $a, $b, $debugLevel) => {
    let var$7, var$8, var$9, var$10, var$11, var$12, $U, $bcFaceAxis, $bcFaceSign, $aCubieCenter, $bCubieCenter, $aLegsSum, $bLegsSum, $i, $FfaceAxis, $F, $FfaceSign, $UfaceAxis, $UfaceSign, $RfaceAxis, $RfaceSign, $DfaceSign, $R, $D, $U_, $F_, $R_, $extrusionAxis, $cFaceAxis, $cFaceSign, $abcFaceAxis, $abcFaceSign, $c, $A, $B, $foo, $bar, $baz;
    var$7 = $rt_compare($debugLevel, 2);
    if (var$7 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(194));
    var$8 = $rt_compare($debugLevel, 3);
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(195)), csm_Arrays_toString($a)), $rt_s(168)), csm_Arrays_toString($b)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    var$11 = $b.data;
    var$12 = $a.data;
    $U = var$12[0];
    $bcFaceAxis = $n - 1 | 0;
    $bcFaceSign =  -$bcFaceAxis | 0;
    $aCubieCenter = csm_Arrays_clamp($U, $bcFaceSign, $bcFaceAxis);
    $bCubieCenter = csm_Arrays_clamp(var$11[0], $bcFaceSign, $bcFaceAxis);
    $aLegsSum = csm_Arrays_repeat(0, $d);
    $bLegsSum = csm_Arrays_repeat(0, $d);
    $i = 0;
    while ($i < var$12.length) {
        $aLegsSum = csm_Arrays_plus($aLegsSum, csm_Arrays_minus($aCubieCenter, var$12[$i]));
        $bLegsSum = csm_Arrays_plus($bLegsSum, csm_Arrays_minus($bCubieCenter, var$11[$i]));
        $i = $i + 1 | 0;
    }
    if ($k == ($d - 3 | 0)) {
        if (var$7 >= 0)
            otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(196));
        $FfaceAxis = 0;
        while (true) {
            $U = $bCubieCenter.data;
            $F = $aCubieCenter.data;
            if ($F[$FfaceAxis] != $U[$FfaceAxis])
                break;
            $FfaceAxis = $FfaceAxis + 1 | 0;
        }
        $FfaceSign = $F[$FfaceAxis] < 0 ? (-1) : 1;
        $i = 0;
        a: {
            while ($i < 3) {
                if (var$12[$i].data[$FfaceAxis] - $F[$FfaceAxis] | 0) {
                    $a = $rt_wrapArray($rt_arraycls($rt_intcls), [var$12[$i], var$12[($i + 1 | 0) % 3 | 0], var$12[($i + 2 | 0) % 3 | 0]]);
                    break a;
                }
                $i = $i + 1 | 0;
            }
        }
        $i = 0;
        b: {
            while ($i < 3) {
                if (var$11[$i].data[$FfaceAxis] - $U[$FfaceAxis] | 0) {
                    $b = $rt_wrapArray($rt_arraycls($rt_intcls), [var$11[$i], var$11[($i + 1 | 0) % 3 | 0], var$11[($i + 2 | 0) % 3 | 0]]);
                    break b;
                }
                $i = $i + 1 | 0;
            }
        }
        $a = $a.data;
        $k = $a[0].data[$FfaceAxis];
        $d = $n + 1 | 0;
        $k = $k == $rt_imul($FfaceSign, $d) ? 1 : 0;
        $b = $b.data;
        csm_NdSolve_access$000($k);
        csm_NdSolve_access$000($b[0].data[$FfaceAxis] == $rt_imul( -$FfaceSign | 0, $d) ? 1 : 0);
        $UfaceAxis = 0;
        while (!($a[1].data[$UfaceAxis] - $F[$UfaceAxis] | 0)) {
            $UfaceAxis = $UfaceAxis + 1 | 0;
        }
        $UfaceSign = $F[$UfaceAxis] < 0 ? (-1) : 1;
        $k = $a[1].data[$UfaceAxis];
        $debugLevel = $rt_imul($UfaceSign, $d);
        csm_NdSolve_access$000($k == $debugLevel ? 1 : 0);
        csm_NdSolve_access$000($b[1].data[$UfaceAxis] == $debugLevel ? 1 : 0);
        $RfaceAxis = 0;
        while (!($a[2].data[$RfaceAxis] - $F[$RfaceAxis] | 0)) {
            $RfaceAxis = $RfaceAxis + 1 | 0;
        }
        $RfaceSign = $F[$RfaceAxis] < 0 ? (-1) : 1;
        $k = $a[2].data[$RfaceAxis];
        $d = $rt_imul($RfaceSign, $d);
        csm_NdSolve_access$000($k == $d ? 1 : 0);
        csm_NdSolve_access$000($b[2].data[$RfaceAxis] == $d ? 1 : 0);
        $DfaceSign =  -$UfaceSign | 0;
        $U = csm_NdSolve$PuzzleManipulation_makeTwist90($UfaceAxis, $UfaceSign, $RfaceAxis, $RfaceSign, $FfaceAxis, $FfaceSign, 1);
        $F = csm_NdSolve$PuzzleManipulation_makeTwist90($FfaceAxis, $FfaceSign, $UfaceAxis, $UfaceSign, $RfaceAxis, $RfaceSign, 1);
        $R = csm_NdSolve$PuzzleManipulation_makeTwist90($RfaceAxis, $RfaceSign, $FfaceAxis, $FfaceSign, $UfaceAxis, $UfaceSign, 1);
        $D = csm_NdSolve$PuzzleManipulation_makeTwist90($UfaceAxis, $DfaceSign, $FfaceAxis, $FfaceSign, $RfaceAxis, $RfaceSign, 1);
        $U_ = csm_NdSolve$PuzzleManipulation_reverseMove($U);
        $F_ = csm_NdSolve$PuzzleManipulation_reverseMove($F);
        $R_ = csm_NdSolve$PuzzleManipulation_reverseMove($R);
        $b = $rt_wrapArray($rt_arraycls($rt_intcls), [$F, $D, $D, $F_, $R_, $D, $D, $R, $U, $R_, $D, $D, $R, $F, $D, $D, $F_, $U_]);
    } else {
        $extrusionAxis = 0;
        while (!(var$12[0].data[$extrusionAxis] && var$12[0].data[$extrusionAxis] == var$12[1].data[$extrusionAxis] && var$12[0].data[$extrusionAxis] == var$12[2].data[$extrusionAxis] && var$12[0].data[$extrusionAxis] == var$11[0].data[$extrusionAxis] && var$12[0].data[$extrusionAxis] == var$11[1].data[$extrusionAxis] && var$12[0].data[$extrusionAxis] == var$11[2].data[$extrusionAxis])) {
            $extrusionAxis = $extrusionAxis + 1 | 0;
        }
        $bcFaceAxis = 0;
        while (true) {
            $F = $aCubieCenter.data;
            $U = $bCubieCenter.data;
            if ($U[$bcFaceAxis] != $F[$bcFaceAxis])
                break;
            $bcFaceAxis = $bcFaceAxis + 1 | 0;
        }
        $bcFaceSign = $U[$bcFaceAxis] < 0 ? (-1) : 1;
        $cFaceAxis = 0;
        while (true) {
            if ($cFaceAxis != $bcFaceAxis && $cFaceAxis != $extrusionAxis) {
                $U = $bLegsSum.data;
                if ($U[$cFaceAxis])
                    break;
            }
            $cFaceAxis = $cFaceAxis + 1 | 0;
        }
        $cFaceSign = $U[$cFaceAxis] < 0 ? (-1) : 1;
        $abcFaceAxis = 0;
        while (!($abcFaceAxis != $extrusionAxis && $abcFaceAxis != $bcFaceAxis && $abcFaceAxis != $cFaceAxis && $aLegsSum.data[$abcFaceAxis])) {
            $abcFaceAxis = $abcFaceAxis + 1 | 0;
        }
        $abcFaceSign = $F[$abcFaceAxis] < 0 ? (-1) : 1;
        $c = csm_Arrays_deepCopy($b);
        $U = $c.data;
        $R = $U[0].data;
        $R[$cFaceAxis] = $R[$cFaceAxis] * (-1) | 0;
        $R = $U[1].data;
        $R[$cFaceAxis] = $R[$cFaceAxis] * (-1) | 0;
        $U = $U[2].data;
        $U[$cFaceAxis] = $U[$cFaceAxis] * (-1) | 0;
        $A = csm_Arrays_deepCopy($a);
        $a = $A.data;
        $R = $a[0].data;
        $U = $a[1].data;
        $a[2].data[$extrusionAxis] = 0;
        $U[$extrusionAxis] = 0;
        $R[$extrusionAxis] = 0;
        $B = csm_Arrays_deepCopy($b);
        $a = $B.data;
        $U = $a[0].data;
        $b = $a[1].data;
        $a[2].data[$extrusionAxis] = 0;
        $b[$extrusionAxis] = 0;
        $U[$extrusionAxis] = 0;
        $a = (csm_Arrays_deepCopy($c)).data;
        $U = $a[0].data;
        $b = $a[1].data;
        $a[2].data[$extrusionAxis] = 0;
        $b[$extrusionAxis] = 0;
        $U[$extrusionAxis] = 0;
        $foo = $rt_createArray($rt_arraycls($rt_intcls), 1);
        $foo.data[0] = csm_NdSolve$PuzzleManipulation_makeTwist90($bcFaceAxis, $bcFaceSign, $abcFaceAxis, $abcFaceSign, $cFaceAxis, $cFaceSign, 1);
        $bar = csm_NdSolve$SolveStuff_twirl_two_canonical_corner_kslabs_COORDS($k + 1 | 0, $n, $d, $A, $B, $debugLevel);
        $baz = $rt_createArray($rt_arraycls($rt_intcls), 2);
        $d = $F[$extrusionAxis] < 0 ? (-1) : 1;
        $b = $baz.data;
        $b[0] = csm_NdSolve$PuzzleManipulation_makeTwist90($extrusionAxis, $d, $bcFaceAxis, $bcFaceSign, $cFaceAxis, $cFaceSign, 1);
        $b[1] = csm_NdSolve$PuzzleManipulation_makeTwist90($extrusionAxis, $F[$extrusionAxis] < 0 ? (-1) : 1, $cFaceAxis, $cFaceSign, $abcFaceAxis, $abcFaceSign, 1);
        $b = csm_Arrays_concat0($rt_wrapArray($rt_arraycls($rt_arraycls($rt_intcls)), [$foo, $bar, $baz, csm_NdSolve$PuzzleManipulation_reverseMoves($bar), csm_NdSolve$PuzzleManipulation_reverseMoves($baz), csm_NdSolve$PuzzleManipulation_reverseMoves($foo)]));
    }
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(120)), csm_Arrays_toString($b)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $b, var$12[0]), var$12[1]));
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $b, var$12[1]), var$12[2]));
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $b, var$12[2]), var$12[0]));
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $b, var$11[0]), var$11[1]));
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $b, var$11[1]), var$11[2]));
    csm_NdSolve_access$000(csm_Arrays_equals(csm_NdSolve$PuzzleManipulation_twist90sCoords($n, $b, var$11[2]), var$11[0]));
    if (var$7 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(197));
    return $b;
},
csm_NdSolve$SolveStuff_flatten_flipPair_or_twirlPair_COORDS = ($k, $n, $d, $A, $B, $debugLevel) => {
    let var$7, var$8, var$9, var$10, $toI, $twoOrThree, $AlegSign, $toI_and_I, var$15, var$16, $AcubieCenter, $BcubieCenter, $cubieCenters_INDICES, $finalFinalTwistSequence, $thoseCoords, $theseCoords, $moreTwists, $BfaceAxis, $BfaceSign, $AlegsSum, $BlegsSum, $i, $AlegAxis, $BlegAxis, $BlegSign, $aRemainingLegsSum, $bRemainingLegsSum, $finalTwistSequence, $subspaceDimensionality, $iAxis, $Ai, $Bi;
    var$7 = $rt_compare($debugLevel, 2);
    if (var$7 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(198));
    var$8 = $rt_compare($debugLevel, 3);
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(199)), csm_Arrays_toString($A)), $rt_s(164)), csm_Arrays_toString($B)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    $toI = $A.data;
    $twoOrThree = $toI.length;
    $AlegSign = $twoOrThree != 2 && $twoOrThree != 3 ? 0 : 1;
    $toI_and_I = $B.data;
    csm_NdSolve_access$000($AlegSign);
    csm_NdSolve_access$000($toI_and_I.length == $twoOrThree ? 1 : 0);
    $toI = $toI[0];
    var$15 = $n - 1 | 0;
    var$16 =  -var$15 | 0;
    $AcubieCenter = csm_Arrays_clamp($toI, var$16, var$15);
    $BcubieCenter = csm_Arrays_clamp($toI_and_I[0], var$16, var$15);
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(200)), csm_Arrays_toString($AcubieCenter)), $rt_s(201)), csm_Arrays_toString($BcubieCenter)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    $cubieCenters_INDICES = $rt_createArray($rt_arraycls($rt_intcls), 2);
    $toI = $cubieCenters_INDICES.data;
    $toI[0] = csm_NdSolve$Utils_coordsToIndex($n, $AcubieCenter);
    $toI[1] = csm_NdSolve$Utils_coordsToIndex($n, $BcubieCenter);
    $toI = (csm_NdSolve$SolveStuff_take_two_ksticker_cubies_to_I_INDICES($k, $n, $d, $cubieCenters_INDICES, $debugLevel)).data[0];
    $toI_and_I = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $toI, $A);
    $finalFinalTwistSequence = $toI_and_I.data;
    $thoseCoords = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $toI, $B);
    $A = $thoseCoords.data;
    $theseCoords = csm_Arrays_clamp($finalFinalTwistSequence[0], var$16, var$15);
    $moreTwists = csm_Arrays_clamp($A[0], var$16, var$15);
    $BfaceAxis = 0;
    while (true) {
        $AcubieCenter = $theseCoords.data;
        if ($AcubieCenter[$BfaceAxis]) {
            $B = $moreTwists.data;
            if ($AcubieCenter[$BfaceAxis] == ( -$B[$BfaceAxis] | 0))
                break;
        }
        $BfaceAxis = $BfaceAxis + 1 | 0;
    }
    $BfaceSign = $B[$BfaceAxis] < 0 ? (-1) : 1;
    $AlegsSum = csm_Arrays_repeat(0, $d);
    $BlegsSum = csm_Arrays_repeat(0, $d);
    $i = 0;
    while ($i < $twoOrThree) {
        $AlegsSum = csm_Arrays_plus($AlegsSum, csm_Arrays_minus($theseCoords, $finalFinalTwistSequence[$i]));
        $BlegsSum = csm_Arrays_plus($BlegsSum, csm_Arrays_minus($moreTwists, $A[$i]));
        $i = $i + 1 | 0;
    }
    if (var$8 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(202));
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(199)), csm_Arrays_toString($toI_and_I)), $rt_s(164)), csm_Arrays_toString($thoseCoords)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(200)), csm_Arrays_toString($theseCoords)), $rt_s(201)), csm_Arrays_toString($moreTwists)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(203)), csm_Arrays_toString($AlegsSum)), $rt_s(204)), csm_Arrays_toString($BlegsSum)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    $B = $AlegsSum.data;
    if ($B[$BfaceAxis] && $BlegsSum.data[$BfaceAxis]) {
        if (var$7 >= 0) {
            otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(205));
            $AlegAxis = $BfaceAxis;
            $AlegSign = $BfaceSign;
        } else {
            $AlegAxis = $BfaceAxis;
            $AlegSign = $BfaceSign;
        }
    } else {
        if (var$7 >= 0)
            otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(206));
        if ($B[$BfaceAxis]) {
            if (var$7 >= 0)
                otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(207));
            $AlegAxis = 0;
            while (!($AlegAxis != $BfaceAxis && $B[$AlegAxis])) {
                $AlegAxis = $AlegAxis + 1 | 0;
            }
            $BlegAxis = 0;
            while (!($BlegAxis != $BfaceAxis && $BlegAxis != $AlegAxis && $BlegsSum.data[$BlegAxis])) {
                $BlegAxis = $BlegAxis + 1 | 0;
            }
        } else {
            if (var$7 >= 0)
                otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(208));
            $BlegAxis = 0;
            while (!($BlegAxis != $BfaceAxis && $BlegsSum.data[$BlegAxis])) {
                $BlegAxis = $BlegAxis + 1 | 0;
            }
            $AlegAxis = 0;
            while (!($AlegAxis != $BfaceAxis && $AlegAxis != $BlegAxis && $B[$AlegAxis])) {
                $AlegAxis = $AlegAxis + 1 | 0;
            }
        }
        $AlegSign = $B[$AlegAxis] < 0 ? (-1) : 1;
        $BlegSign = $BlegsSum.data[$BlegAxis] < 0 ? (-1) : 1;
        if (var$8 >= 0) {
            var$9 = jl_System_out();
            var$10 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(209)), $BfaceAxis), $rt_s(210)), $BfaceSign));
            otcic_JsConsolePrintStream_println(var$9, var$10);
        }
        if (var$8 >= 0) {
            var$9 = jl_System_out();
            var$10 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(211)), $AlegAxis), $rt_s(212)), $AlegSign));
            otcic_JsConsolePrintStream_println(var$9, var$10);
        }
        if (var$8 >= 0) {
            var$9 = jl_System_out();
            var$10 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(213)), $BlegAxis), $rt_s(214)), $BlegSign));
            otcic_JsConsolePrintStream_println(var$9, var$10);
        }
        $moreTwists = $rt_wrapArray($rt_arraycls($rt_intcls), [csm_NdSolve$PuzzleManipulation_makeTwist90($BfaceAxis, $BfaceSign, $AlegAxis, $AlegSign, $BlegAxis, $BlegSign, 1), csm_NdSolve$PuzzleManipulation_makeTwist90($AlegAxis, $AlegSign, $BlegAxis, $BlegSign, $BfaceAxis, $BfaceSign, 1)]);
        if (var$8 >= 0) {
            var$9 = jl_System_out();
            var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(215)), csm_Arrays_toString($moreTwists)));
            otcic_JsConsolePrintStream_println(var$9, var$10);
        }
        $toI = csm_Arrays_concat($toI, $moreTwists);
        $thoseCoords = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $moreTwists, $thoseCoords);
        $moreTwists = csm_Arrays_clamp($thoseCoords.data[0], var$16, var$15);
        if (var$8 >= 0) {
            var$9 = jl_System_out();
            var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(199)), csm_Arrays_toString($toI_and_I)), $rt_s(164)), csm_Arrays_toString($thoseCoords)));
            otcic_JsConsolePrintStream_println(var$9, var$10);
        }
        if (var$8 >= 0) {
            var$9 = jl_System_out();
            var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(200)), csm_Arrays_toString($theseCoords)), $rt_s(201)), csm_Arrays_toString($moreTwists)));
            otcic_JsConsolePrintStream_println(var$9, var$10);
        }
        $A = $moreTwists.data;
        csm_NdSolve_access$000($A[$AlegAxis] ? 1 : 0);
        csm_NdSolve_access$000($A[$AlegAxis] == ( -$AcubieCenter[$AlegAxis] | 0) ? 1 : 0);
        if (var$8 >= 0) {
            var$9 = jl_System_out();
            var$10 = jl_StringBuilder_toString(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(209)), $AlegAxis), $rt_s(210)), $AlegSign));
            otcic_JsConsolePrintStream_println(var$9, var$10);
        }
        csm_NdSolve_access$000(csm_Arrays_nIndicesDifferent($theseCoords, $moreTwists) == 1 ? 1 : 0);
    }
    $aRemainingLegsSum = csm_Arrays_repeat(0, $d);
    $bRemainingLegsSum = csm_Arrays_repeat(0, $d);
    $i = 0;
    while ($i < $twoOrThree) {
        $B = $thoseCoords.data;
        $aRemainingLegsSum = csm_Arrays_plus($aRemainingLegsSum, csm_Arrays_minus($theseCoords, $finalFinalTwistSequence[$i]));
        $bRemainingLegsSum = csm_Arrays_plus($bRemainingLegsSum, csm_Arrays_minus($moreTwists, $B[$i]));
        $i = $i + 1 | 0;
    }
    $A = $bRemainingLegsSum.data;
    $k = $A[$AlegAxis] ? 1 : 0;
    $B = $aRemainingLegsSum.data;
    csm_NdSolve_access$000($k);
    csm_NdSolve_access$000($A[$AlegAxis] == ( -$B[$AlegAxis] | 0) ? 1 : 0);
    $B[$AlegAxis] = 0;
    $A[$AlegAxis] = 0;
    $finalTwistSequence = csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords($AlegAxis, $AlegSign, $rt_wrapArray($rt_arraycls($rt_intcls), [$bRemainingLegsSum, $moreTwists]), $rt_wrapArray($rt_arraycls($rt_intcls), [$aRemainingLegsSum, $moreTwists]), 1, $debugLevel);
    $toI = csm_Arrays_concat($toI, $finalTwistSequence);
    if (var$8 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(216));
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(199)), csm_Arrays_toString($toI_and_I)), $rt_s(164)), csm_Arrays_toString($thoseCoords)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    $aRemainingLegsSum = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $finalTwistSequence, $thoseCoords);
    $bRemainingLegsSum = $aRemainingLegsSum.data;
    csm_NdSolve_access$000(csm_Arrays_equals($moreTwists, csm_Arrays_clamp($bRemainingLegsSum[0], var$16, var$15)));
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(217)), csm_Arrays_toString($toI_and_I)), $rt_s(218)), csm_Arrays_toString($aRemainingLegsSum)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    $subspaceDimensionality = 0;
    $iAxis = 0;
    while ($iAxis < $d) {
        a: {
            b: {
                if (!($finalFinalTwistSequence[0].data[$iAxis] - $AcubieCenter[$iAxis] | 0) && !($finalFinalTwistSequence[1].data[$iAxis] - $AcubieCenter[$iAxis] | 0) && !($finalFinalTwistSequence.length == 3 && ($finalFinalTwistSequence[2].data[$iAxis] - $AcubieCenter[$iAxis] | 0))) {
                    $B = $moreTwists.data;
                    if (!($bRemainingLegsSum[0].data[$iAxis] - $B[$iAxis] | 0) && !($bRemainingLegsSum[1].data[$iAxis] - $B[$iAxis] | 0)) {
                        if ($bRemainingLegsSum.length == 3) {
                            if ($bRemainingLegsSum[2].data[$iAxis] - $B[$iAxis] | 0)
                                break b;
                            break a;
                        }
                        break a;
                    }
                }
            }
            $subspaceDimensionality = $subspaceDimensionality + 1 | 0;
        }
        $iAxis = $iAxis + 1 | 0;
    }
    csm_NdSolve_access$000($subspaceDimensionality == $twoOrThree ? 1 : 0);
    csm_NdSolve_access$000(csm_Arrays_nIndicesDifferent($theseCoords, $moreTwists) == 1 ? 1 : 0);
    if ($twoOrThree == 3) {
        $Ai = 0;
        while (!($finalFinalTwistSequence[$Ai].data[$AlegAxis] - $AcubieCenter[$AlegAxis] | 0)) {
            $Ai = $Ai + 1 | 0;
        }
        $Bi = 0;
        while (true) {
            $B = $moreTwists.data;
            if ($bRemainingLegsSum[$Bi].data[$AlegAxis] - $B[$AlegAxis] | 0)
                break;
            $Bi = $Bi + 1 | 0;
        }
        csm_NdSolve_access$000(csm_Arrays_equals(csm_Arrays_minus($finalFinalTwistSequence[$Ai], $theseCoords), csm_Arrays_minus($moreTwists, $bRemainingLegsSum[$Bi])));
        $k = ($Ai + 1 | 0) % 3 | 0;
        $A = csm_Arrays_minus($finalFinalTwistSequence[$k], $theseCoords);
        $BlegSign = ($Bi + 1 | 0) % 3 | 0;
        if (!csm_Arrays_equals($A, csm_Arrays_minus($bRemainingLegsSum[$BlegSign], $moreTwists))) {
            $A = csm_Arrays_minus($finalFinalTwistSequence[$k], $theseCoords);
            $i = ($Bi + 2 | 0) % 3 | 0;
            csm_NdSolve_access$000(csm_Arrays_equals($A, csm_Arrays_minus($bRemainingLegsSum[$i], $moreTwists)));
            $theseCoords = $rt_wrapArray($rt_arraycls($rt_intcls), [$bRemainingLegsSum[$Bi], $bRemainingLegsSum[$BlegSign], $bRemainingLegsSum[$i]]);
            $thoseCoords = $rt_wrapArray($rt_arraycls($rt_intcls), [$bRemainingLegsSum[$Bi], $bRemainingLegsSum[$i], $bRemainingLegsSum[$BlegSign]]);
            csm_NdSolve_access$000($d >= 5 ? 1 : 0);
            $finalFinalTwistSequence = csm_NdSolve$SolveStuff_find_oneface_twist_sequence_taking_these_coords_to_those_coords($AlegAxis, $AlegSign, $theseCoords, $thoseCoords, 1, $debugLevel);
            $toI = csm_Arrays_concat($toI, $finalFinalTwistSequence);
            if (var$8 >= 0)
                otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(219));
            if (var$8 >= 0) {
                var$9 = jl_System_out();
                var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(199)), csm_Arrays_toString($toI_and_I)), $rt_s(164)), csm_Arrays_toString($aRemainingLegsSum)));
                otcic_JsConsolePrintStream_println(var$9, var$10);
            }
            $aRemainingLegsSum = csm_NdSolve$PuzzleManipulation_twist90sCoordss($n, $finalFinalTwistSequence, $aRemainingLegsSum);
            csm_NdSolve_access$000(csm_Arrays_equals($moreTwists, csm_Arrays_clamp($aRemainingLegsSum.data[0], var$16, var$15)));
        }
    }
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(217)), csm_Arrays_toString($toI_and_I)), $rt_s(220)), csm_Arrays_toString($aRemainingLegsSum)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    if (var$8 >= 0) {
        var$9 = jl_System_out();
        var$10 = jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(120)), csm_Arrays_toString($toI)));
        otcic_JsConsolePrintStream_println(var$9, var$10);
    }
    if (var$7 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(221));
    $A = $rt_createArray(jl_Object, 2);
    $B = $A.data;
    $B[0] = $toI;
    $B[1] = null;
    return $A;
},
csm_NdSolve$SolveStuff_puzzleStateIsOdd = ($n, $d, $puzzleIndices) => {
    let var$4, var$5, $scratch, $isOdd, $nIndices, $iIndex, var$10, var$11, $index, $hist, $cycleSize;
    var$4 = new jl_Object;
    var$5 = $n + 2 | 0;
    $scratch = csm_Arrays_repeat0(var$4, var$5, $d);
    $isOdd = 0;
    $nIndices = csm_Arrays_intpow(var$5, $d);
    $iIndex = 0;
    var$10 = $n + 1 | 0;
    var$11 = $rt_compare($n, 2);
    while ($iIndex < $nIndices) {
        $index = csm_Arrays_unFlatIndex($iIndex, var$5, $d);
        $hist = (csm_NdSolve$Utils_histogram(var$5, $index)).data;
        if (!$hist[0] && !$hist[var$10] && ($hist[1] + $hist[$n] | 0) == (!var$11 ? $d : 2) ? 1 : 0) {
            $cycleSize = 0;
            while (csm_Arrays_get($scratch, $index) !== null) {
                $cycleSize = $cycleSize + 1 | 0;
                csm_Arrays_set($scratch, $index, null);
                $index = csm_Arrays_get($puzzleIndices, $index);
            }
            if ($cycleSize && !($cycleSize % 2 | 0))
                $isOdd = !$isOdd ? 1 : 0;
        }
        $iIndex = $iIndex + 1 | 0;
    }
    return $isOdd;
},
csm_NdSolve$SolveStuff_is_positioned_up_to = ($whichToCheck, $maxToCheck, $n, $d, $puz, $debugLevel) => {
    let var$7, $nIndices, $iIndex, var$10, $index, var$12, var$13, var$14, $nStickersOnThisCubie, $i, var$17, var$18;
    var$7 = $n + 2 | 0;
    $nIndices = csm_Arrays_intpow(var$7, $d);
    $iIndex = 0;
    var$10 = $n + 1 | 0;
    while ($iIndex < $nIndices) {
        $index = csm_Arrays_unFlatIndex($iIndex, var$7, $d);
        var$12 = 0;
        a: {
            b: {
                while (var$12 < $d) {
                    var$13 = $index.data;
                    if (!var$13[var$12])
                        break b;
                    if (var$13[var$12] == var$10)
                        break b;
                    var$12 = var$12 + 1 | 0;
                }
                var$14 = 1;
                break a;
            }
            var$14 = 0;
        }
        if (var$14) {
            $nStickersOnThisCubie = 0;
            $i = 0;
            while ($i < $d) {
                var$13 = $index.data;
                if (!(var$13[$i] > 1 && var$13[$i] < $n))
                    $nStickersOnThisCubie = $nStickersOnThisCubie + 1 | 0;
                $i = $i + 1 | 0;
            }
            if ($nStickersOnThisCubie <= $maxToCheck && ($whichToCheck >> $nStickersOnThisCubie & 1) == 1 && !csm_Arrays_equals(csm_Arrays_get($puz, $index), $index)) {
                if ($debugLevel >= 2) {
                    var$17 = jl_System_out();
                    var$18 = new jl_StringBuilder;
                    jl_AbstractStringBuilder__init_(var$18);
                    jl_AbstractStringBuilder_append(var$18, $rt_s(222));
                    var$18 = jl_StringBuilder_append0(var$18, $maxToCheck);
                    jl_AbstractStringBuilder_append(var$18, $rt_s(223));
                    var$18 = jl_StringBuilder_append0(var$18, $nStickersOnThisCubie);
                    jl_AbstractStringBuilder_append(var$18, $rt_s(224));
                    jl_AbstractStringBuilder_append(var$18, csm_Arrays_toString(csm_Arrays_get($puz, $index)));
                    jl_AbstractStringBuilder_append(var$18, $rt_s(225));
                    jl_AbstractStringBuilder_append(var$18, csm_Arrays_toString($index));
                    jl_AbstractStringBuilder_append(var$18, $rt_s(2));
                    var$18 = jl_AbstractStringBuilder_toString(var$18);
                    otcic_JsConsolePrintStream_println(var$17, var$18);
                }
                return 0;
            }
        }
        $iIndex = $iIndex + 1 | 0;
    }
    return 1;
},
csm_NdSolve$SolveStuff_is_oriented_up_to = ($whichToCheck, $maxToCheck, $n, $d, $puz, $debugLevel) => {
    let var$7, var$8, var$9, var$10, $nIndices, $iIndex, $index, $nStickersOnThisCubie, $i, var$16;
    var$7 = $rt_compare($debugLevel, 2);
    if (var$7 >= 0) {
        var$8 = jl_System_out();
        var$9 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$9);
        jl_AbstractStringBuilder_append(var$9, $rt_s(226));
        var$9 = jl_StringBuilder_append0(var$9, $maxToCheck);
        jl_AbstractStringBuilder_append(var$9, $rt_s(227));
        var$9 = jl_AbstractStringBuilder_toString(var$9);
        otcic_JsConsolePrintStream_println(var$8, var$9);
    }
    if ($n > 1) {
        var$10 = $n + 2 | 0;
        $nIndices = csm_Arrays_intpow(var$10, $d);
        $iIndex = 0;
        while ($iIndex < $nIndices) {
            $index = csm_Arrays_unFlatIndex($iIndex, var$10, $d);
            if (csm_NdSolve$PuzzleManipulation_access$300($n, $d, $index)) {
                $nStickersOnThisCubie = 0;
                $i = 0;
                while ($i < $d) {
                    var$16 = $index.data;
                    if (!(var$16[$i] > 1 && var$16[$i] < $n))
                        $nStickersOnThisCubie = $nStickersOnThisCubie + 1 | 0;
                    $i = $i + 1 | 0;
                }
                if ($nStickersOnThisCubie <= $maxToCheck && ($whichToCheck >> $nStickersOnThisCubie & 1) == 1 && !csm_Arrays_equals(csm_Arrays_get($puz, $index), $index)) {
                    if (var$7 >= 0) {
                        var$8 = jl_System_out();
                        var$9 = new jl_StringBuilder;
                        jl_AbstractStringBuilder__init_(var$9);
                        jl_AbstractStringBuilder_append(var$9, $rt_s(228));
                        var$9 = jl_StringBuilder_append0(var$9, $maxToCheck);
                        jl_AbstractStringBuilder_append(var$9, $rt_s(223));
                        var$9 = jl_StringBuilder_append0(var$9, $nStickersOnThisCubie);
                        jl_AbstractStringBuilder_append(var$9, $rt_s(229));
                        jl_AbstractStringBuilder_append(var$9, csm_Arrays_toString(csm_Arrays_get($puz, $index)));
                        jl_AbstractStringBuilder_append(var$9, $rt_s(225));
                        jl_AbstractStringBuilder_append(var$9, csm_Arrays_toString($index));
                        jl_AbstractStringBuilder_append(var$9, $rt_s(2));
                        $puz = jl_AbstractStringBuilder_toString(var$9);
                        otcic_JsConsolePrintStream_println(var$8, $puz);
                    }
                    return 0;
                }
            }
            $iIndex = $iIndex + 1 | 0;
        }
        if (var$7 >= 0) {
            $puz = jl_System_out();
            var$8 = new jl_StringBuilder;
            jl_AbstractStringBuilder__init_(var$8);
            jl_AbstractStringBuilder_append(var$8, $rt_s(230));
            var$8 = jl_StringBuilder_append0(var$8, $maxToCheck);
            jl_AbstractStringBuilder_append(var$8, $rt_s(231));
            var$8 = jl_AbstractStringBuilder_toString(var$8);
            otcic_JsConsolePrintStream_println($puz, var$8);
        }
        return 1;
    }
    if (var$7 >= 0) {
        $puz = jl_System_out();
        var$8 = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_(var$8);
        jl_AbstractStringBuilder_append(var$8, $rt_s(230));
        var$8 = jl_StringBuilder_append0(var$8, $maxToCheck);
        jl_AbstractStringBuilder_append(var$8, $rt_s(232));
        var$8 = jl_AbstractStringBuilder_toString(var$8);
        otcic_JsConsolePrintStream_println($puz, var$8);
    }
    return 1;
},
csm_NdSolve$SolveStuff_isSolvable = ($n, $d, $puz, $whichToCheckPositions, $whichToCheckOrientations, $progressWriter, $debugLevel) => {
    let var$8, var$9, $solvableSoFar, $puzzleIndices, var$12, $nIndices, $nInsideOut, $iIndex, var$16, $index, $hist, $theseCoords, $rots, $thoseCoords, $cycle, $i, $fromStickerIndex, $toStickerIndex, $wasOdd, $scratch, $k, var$29, $isOdd, $doCheckPositions, $flipOrTwirl, $doCheckOrientations, $isOdd_0, $iIndex_0, $cycleLength, $isKStickerCubieCenter, $i_0, $stickerIndex, $stickerTarget, $twirlModulus, $index_0, $det;
    var$8 = $rt_compare($debugLevel, 1);
    if (var$8 >= 0)
        otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(233));
    var$9 = $progressWriter !== null ? ji_PrintWriter__init_($progressWriter, 1) : $progressWriter;
    $solvableSoFar = 1;
    if (var$9 !== null) {
        ji_PrintWriter_print(var$9, $rt_s(234));
        ji_PrintWriter_flush(var$9);
    }
    $puzzleIndices = csm_NdSolve$SolveStuff_figureOutWhereIndicesWantToBe($n, $d, $puz);
    if (var$9 !== null)
        ji_PrintWriter_println(var$9, $rt_s(235));
    if ($n != 1) {
        csm_NdSolve_access$000(!($whichToCheckOrientations & ($whichToCheckPositions ^ (-1))) ? 1 : 0);
        var$12 = $n + 2 | 0;
        $nIndices = csm_Arrays_intpow(var$12, $d);
        $nInsideOut = 0;
        if (var$9 !== null) {
            ji_PrintWriter_print(var$9, $rt_s(236));
            ji_PrintWriter_flush(var$9);
        }
        $iIndex = 0;
        var$16 = $n + 1 | 0;
        a: {
            while ($iIndex < $nIndices) {
                $index = csm_Arrays_unFlatIndex($iIndex, var$12, $d);
                $hist = (csm_NdSolve$Utils_histogram(var$12, $index)).data;
                if (($hist[1] + $hist[$n] | 0) == $d ? 1 : 0) {
                    $theseCoords = $rt_createArray($rt_arraycls($rt_intcls), $d);
                    $rots = $theseCoords.data;
                    $thoseCoords = $rt_createArray($rt_arraycls($rt_intcls), $d);
                    $cycle = $thoseCoords.data;
                    $i = 0;
                    while ($i < $d) {
                        $fromStickerIndex = csm_Arrays_copy($index);
                        $hist = $fromStickerIndex.data;
                        $hist[$i] = $hist[$i] == 1 ? 0 : var$16;
                        $toStickerIndex = csm_Arrays_get($puzzleIndices, $fromStickerIndex);
                        $rots[$i] = csm_NdSolve$Utils_indexToCoords($n, $fromStickerIndex);
                        $cycle[$i] = csm_NdSolve$Utils_indexToCoords($n, $toStickerIndex);
                        $i = $i + 1 | 0;
                    }
                    if (csm_NdSolve$SolveStuff_find_rotation_sequence_taking_these_coords_to_those_coords($theseCoords, $thoseCoords, 1, $debugLevel) === null) {
                        $solvableSoFar = 0;
                        $nInsideOut = 1;
                        break a;
                    }
                }
                $iIndex = $iIndex + 1 | 0;
            }
        }
        if (var$9 !== null)
            ji_PrintWriter_println(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(2)), $nInsideOut), $rt_s(181)), csm_Arrays_intpow(2, $d)), $rt_s(237)), !$nInsideOut ? $rt_s(238) : $rt_s(239))));
        if (var$9 !== null) {
            ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(240)), $n == 2 ? $d : 2), $rt_s(241))));
            ji_PrintWriter_flush(var$9);
        }
        $wasOdd = csm_NdSolve$SolveStuff_puzzleStateIsOdd($n, $d, $puzzleIndices);
        if ($wasOdd) {
            $puzzleIndices = csm_NdSolve$PuzzleManipulation_twist90($n, $d, $puzzleIndices, $rt_createIntArrayFromData([0, 1, 1, 2, 1]));
            if (var$9 !== null)
                ji_PrintWriter_println(var$9, $rt_s(242));
        } else if (var$9 !== null)
            ji_PrintWriter_println(var$9, $rt_s(243));
        $scratch = csm_Arrays_repeat0(jl_Object__init_(), var$12, $d);
        $k = 2;
        $i = $rt_compare($n, 3);
        $iIndex = $rt_compare($d, 3);
        var$29 = $rt_compare($d, 4);
        while (true) {
            $isOdd = $rt_compare($k, $d);
            if ($isOdd > 0)
                break;
            if (!($i < 0 && $isOdd < 0)) {
                $debugLevel = 1 << $k;
                $doCheckPositions = $whichToCheckPositions & $debugLevel ? 1 : 0;
                $flipOrTwirl = !$isOdd ? $rt_s(244) : $rt_s(245);
                if ($doCheckPositions) {
                    $doCheckOrientations = $whichToCheckOrientations & $debugLevel ? 1 : 0;
                    if (!($k == 2 && !$wasOdd)) {
                        if (var$9 !== null) {
                            ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(240)), $k), $rt_s(241))));
                            ji_PrintWriter_flush(var$9);
                        }
                        $isOdd_0 = 0;
                        $iIndex_0 = 0;
                        while ($iIndex_0 < $nIndices) {
                            $index = csm_Arrays_unFlatIndex($iIndex_0, var$12, $d);
                            $hist = (csm_NdSolve$Utils_histogram(var$12, $index)).data;
                            if (!$hist[0] && !$hist[var$16] && ($hist[1] + $hist[$n] | 0) == $k ? 1 : 0) {
                                $cycleLength = 0;
                                while (csm_Arrays_get($scratch, $index) !== null) {
                                    $cycleLength = $cycleLength + 1 | 0;
                                    csm_Arrays_set($scratch, $index, null);
                                    $index = csm_Arrays_get($puzzleIndices, $index);
                                }
                                if ($cycleLength > 0 && !($cycleLength % 2 | 0))
                                    $isOdd_0 = !$isOdd_0 ? 1 : 0;
                            }
                            $iIndex_0 = $iIndex_0 + 1 | 0;
                        }
                        if ($isOdd_0) {
                            $solvableSoFar = 0;
                            if (var$9 !== null)
                                ji_PrintWriter_println(var$9, $rt_s(246));
                        } else if (var$9 !== null)
                            ji_PrintWriter_println(var$9, $rt_s(243));
                    }
                    if ($doCheckOrientations) {
                        if (var$9 !== null) {
                            ji_PrintWriter_print(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(247)), $flipOrTwirl), $rt_s(248)), $k), $rt_s(241))));
                            ji_PrintWriter_flush(var$9);
                        }
                        if (!(!$isOdd && $nInsideOut > 0)) {
                            $iIndex_0 = 0;
                            while ($iIndex_0 < $nIndices) {
                                $index = csm_Arrays_unFlatIndex($iIndex_0, var$12, $d);
                                $hist = (csm_NdSolve$Utils_histogram(var$12, $index)).data;
                                $isKStickerCubieCenter = !$hist[0] && !$hist[var$16] && ($hist[1] + $hist[$n] | 0) == $k ? 1 : 0;
                                b: {
                                    if ($isKStickerCubieCenter)
                                        while (true) {
                                            $hist = csm_Arrays_get($puzzleIndices, $index);
                                            if (csm_Arrays_equals($hist, $index))
                                                break b;
                                            csm_Arrays_set($puzzleIndices, $index, csm_Arrays_get($puzzleIndices, $hist));
                                            csm_Arrays_set($puzzleIndices, $hist, $hist);
                                            $i_0 = 0;
                                            while ($i_0 < $d) {
                                                $hist = $index.data;
                                                if (!($hist[$i_0] != 1 && $hist[$i_0] != $n)) {
                                                    $stickerIndex = csm_Arrays_copy($index);
                                                    $stickerIndex.data[$i_0] = $hist[$i_0] == 1 ? 0 : var$16;
                                                    $stickerTarget = csm_Arrays_get($puzzleIndices, $stickerIndex);
                                                    csm_Arrays_set($puzzleIndices, $stickerIndex, csm_Arrays_get($puzzleIndices, $stickerTarget));
                                                    csm_Arrays_set($puzzleIndices, $stickerTarget, $stickerTarget);
                                                }
                                                $i_0 = $i_0 + 1 | 0;
                                            }
                                        }
                                }
                                $iIndex_0 = $iIndex_0 + 1 | 0;
                            }
                            if (!$isOdd) {
                                if (!($iIndex && var$29)) {
                                    $twirlModulus = 0;
                                    $iIndex_0 = 0;
                                    while ($iIndex_0 < $nIndices) {
                                        $index_0 = csm_Arrays_unFlatIndex($iIndex_0, var$12, $d);
                                        $index = (csm_NdSolve$Utils_histogram(var$12, $index_0)).data;
                                        if (($index[0] + $index[var$16] | 0) == 1 && ((($index[0] + $index[1] | 0) + $index[$n] | 0) + $index[var$16] | 0) == $k ? 1 : 0) {
                                            $cycle = $rt_createArray($rt_arraycls($rt_intcls), 0);
                                            while (csm_Arrays_get($scratch, $index_0) !== null) {
                                                $cycle = csm_Arrays_append($cycle, $index_0);
                                                csm_Arrays_set($scratch, $index_0, null);
                                                $index_0 = csm_Arrays_get($puzzleIndices, $index_0);
                                            }
                                            if (!$iIndex)
                                                csm_NdSolve_access$000($cycle.data.length != 2 ? 1 : 0);
                                            $debugLevel = $cycle.data.length;
                                            if ($debugLevel && $debugLevel != 1 && $debugLevel != 2) {
                                                csm_NdSolve_access$000($debugLevel == 3 ? 1 : 0);
                                                if (!var$29)
                                                    $cycle = csm_Arrays_append($cycle, csm_Arrays_clamp($index_0, 1, $n));
                                                $det = csm_Arrays_intdet(csm_NdSolve$Utils_indexsToCoordss($n, $cycle));
                                                csm_NdSolve_access$000($det ? 1 : 0);
                                                $twirlModulus = $det < 0 ? $twirlModulus + (-1) | 0 : $twirlModulus + 1 | 0;
                                            }
                                        }
                                        $iIndex_0 = $iIndex_0 + 1 | 0;
                                    }
                                    if ($twirlModulus % 3 | 0) {
                                        $solvableSoFar = 0;
                                        if (var$9 !== null)
                                            ji_PrintWriter_println(var$9, $rt_s(249));
                                    } else if (var$9 !== null)
                                        ji_PrintWriter_println(var$9, $rt_s(250));
                                } else if (var$9 !== null)
                                    ji_PrintWriter_println(var$9, $rt_s(251));
                            } else {
                                $isOdd = 0;
                                $iIndex_0 = 0;
                                while ($iIndex_0 < $nIndices) {
                                    $index = csm_Arrays_unFlatIndex($iIndex_0, var$12, $d);
                                    $hist = (csm_NdSolve$Utils_histogram(var$12, $index)).data;
                                    if (($hist[0] + $hist[var$16] | 0) == 1 && ((($hist[0] + $hist[1] | 0) + $hist[$n] | 0) + $hist[var$16] | 0) == $k ? 1 : 0) {
                                        $cycleLength = 0;
                                        while (csm_Arrays_get($scratch, $index) !== null) {
                                            $cycleLength = $cycleLength + 1 | 0;
                                            csm_Arrays_set($scratch, $index, null);
                                            $index = csm_Arrays_get($puzzleIndices, $index);
                                        }
                                        if ($cycleLength > 0 && !($cycleLength % 2 | 0))
                                            $isOdd = !$isOdd ? 1 : 0;
                                    }
                                    $iIndex_0 = $iIndex_0 + 1 | 0;
                                }
                                if ($isOdd) {
                                    $solvableSoFar = 0;
                                    if (var$9 !== null)
                                        ji_PrintWriter_println(var$9, $rt_s(246));
                                } else if (var$9 !== null)
                                    ji_PrintWriter_println(var$9, $rt_s(243));
                            }
                        } else if (var$9 !== null)
                            ji_PrintWriter_println(var$9, $rt_s(252));
                    } else if (var$9 !== null)
                        ji_PrintWriter_println(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(247)), $flipOrTwirl), $rt_s(248)), $k), $rt_s(106))));
                } else if (var$9 !== null) {
                    ji_PrintWriter_println(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(240)), $k), $rt_s(106))));
                    ji_PrintWriter_println(var$9, jl_StringBuilder_toString(jl_StringBuilder_append(jl_StringBuilder_append0(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder_append(jl_StringBuilder__init_(), $rt_s(247)), $flipOrTwirl), $rt_s(248)), $k), $rt_s(106))));
                }
            }
            $k = $k + 1 | 0;
        }
        if (var$9 !== null) {
            if ($solvableSoFar)
                ji_PrintWriter_println(var$9, $rt_s(253));
            else
                ji_PrintWriter_println(var$9, $rt_s(254));
            ji_PrintWriter_println0(var$9);
        }
        if (var$8 >= 0)
            otcic_JsConsolePrintStream_println(jl_System_out(), $rt_s(255));
        return $solvableSoFar;
    }
    return 1;
},
csm_NdSolve$SolveStuff_access$400 = ($x0, $x1, $x2) => {
    return csm_NdSolve$SolveStuff_figureOutWhereIndicesWantToBe($x0, $x1, $x2);
},
jl_StringIndexOutOfBoundsException = $rt_classWithoutFields(jl_IndexOutOfBoundsException),
jl_StringBuffer = $rt_classWithoutFields(jl_AbstractStringBuilder),
jl_StringBuffer_append = ($this, $s) => {
    let var$2, var$3, var$4, var$5, var$6, var$7;
    var$2 = 0;
    $s = $s;
    var$3 = $s.$nativeString.length;
    var$4 = $this;
    var$5 = var$4.$length0;
    var$4 = var$4;
    if (var$2 <= var$3 && var$3 <= $s.$nativeString.length) {
        jl_AbstractStringBuilder_insertSpace(var$4, var$5, (var$5 + var$3 | 0) - var$2 | 0);
        while (var$2 < var$3) {
            var$6 = var$4.$buffer.data;
            var$7 = var$5 + 1 | 0;
            var$6[var$5] = jl_String_charAt($s, var$2);
            var$2 = var$2 + 1 | 0;
            var$5 = var$7;
        }
        return $this;
    }
    $s = new jl_IndexOutOfBoundsException;
    jl_RuntimeException__init_($s);
    $rt_throw($s);
},
jl_StringBuffer_ensureCapacity = ($this, var$1) => {
    jl_AbstractStringBuilder_ensureCapacity($this, var$1);
},
jl_StringBuffer_insert1 = ($this, var$1, var$2) => {
    jl_AbstractStringBuilder_insert0($this, var$1, var$2);
    return $this;
},
jl_StringBuffer_insert0 = ($this, var$1, var$2) => {
    jl_AbstractStringBuilder_insert1($this, var$1, var$2);
    return $this;
},
jl_StringBuffer_insert = ($this, var$1, var$2) => {
    jl_AbstractStringBuilder_insert($this, var$1, var$2);
    return $this;
},
jl_AutoCloseable = $rt_classWithoutFields(0),
ji_Closeable = $rt_classWithoutFields(0),
ji_Flushable = $rt_classWithoutFields(0),
ji_OutputStream = $rt_classWithoutFields();
function ji_FilterOutputStream() {
    ji_OutputStream.call(this);
    this.$out1 = null;
}
function ji_PrintStream() {
    let a = this; ji_FilterOutputStream.call(a);
    a.$autoFlush = 0;
    a.$sb = null;
    a.$buffer0 = null;
    a.$charset = null;
}
let otcic_JsConsolePrintStream = $rt_classWithoutFields(ji_PrintStream),
otcic_JsConsolePrintStream__init_ = $this => {
    let var$1, var$2;
    var$1 = null;
    var$2 = null;
    $this.$out1 = var$1;
    var$1 = new jl_StringBuilder;
    jl_AbstractStringBuilder__init_(var$1);
    $this.$sb = var$1;
    $this.$buffer0 = $rt_createCharArray(32);
    $this.$autoFlush = 0;
    $this.$charset = var$2;
},
otcic_JsConsolePrintStream_println = ($this, $s) => {
    $this.$print($s);
    $this.$print($rt_s(256));
},
otcic_JsConsolePrintStream_println0 = $this => {
    otcic_JSStderrPrintStream_print($this, $rt_s(256));
},
otcic_JSStdoutPrintStream = $rt_classWithoutFields(otcic_JsConsolePrintStream),
otcic_JSStdoutPrintStream_print = ($this, $s) => {
    if ($s === null)
        $s = $rt_s(1);
    $rt_putStdout($rt_ustr($s));
},
jur_PatternFactory = $rt_classWithoutFields(),
jur_PatternFactory_pattern = ($source, $flags, $start, $groupCount, $compCount, $consCount) => {
    let $pattern;
    $pattern = new jur_Pattern;
    $pattern.$backRefs = $rt_createArray(jur_FSet, 10);
    $pattern.$globalGroupIndex = (-1);
    $pattern.$compCount = (-1);
    $pattern.$consCount = (-1);
    $pattern.$source = $source;
    $pattern.$flags0 = $flags;
    $pattern.$start1 = $start;
    $pattern.$globalGroupIndex = $groupCount;
    $pattern.$compCount = $compCount;
    $pattern.$consCount = $consCount;
    $pattern.$namedGroups = ju_Collections_EMPTY_MAP;
    return $pattern;
},
jur_PatternFactory_bitSetCharClass = ($negative, $mayContainSupplCodepoints) => {
    let $charClass, var$4, var$5, var$6;
    $charClass = new jur_CharClass$BitSetCharClass;
    var$4 = new ju_BitSet;
    var$4.$data = $rt_createIntArray(2);
    var$5 = new ju_BitSet;
    var$5.$data = $rt_createIntArray(64);
    $charClass.$lowHighSurrogates = var$5;
    $charClass.$bs = var$4;
    var$5 = $charClass;
    var$6 = var$5.$alt;
    if (var$6 ^ $negative) {
        var$5.$alt = !var$6 ? 1 : 0;
        var$5.$altSurrogates = !var$5.$altSurrogates ? 1 : 0;
    }
    if ($negative)
        var$5.$mayContainSupplCodepoints0 = 1;
    $charClass.$mayContainSupplCodepoints0 = $mayContainSupplCodepoints;
    return $charClass;
},
jur_PatternFactory_addCharClassRange = ($charClass, $from, $to) => {
    let var$4, var$5, var$6, var$7, var$8, var$9, var$10;
    a: {
        if ($charClass instanceof jur_CharClass$BitSetCharClass) {
            $charClass = $charClass.$bs;
            if ($from >= 0) {
                var$4 = $rt_compare($from, $to);
                if (var$4 <= 0) {
                    if (var$4) {
                        var$5 = $from / 32 | 0;
                        var$6 = $to / 32 | 0;
                        if ($to > $charClass.$length1) {
                            var$4 = var$6 + 1 | 0;
                            var$7 = $charClass.$data.data.length;
                            if (var$7 < var$4) {
                                var$4 = jl_Math_max((var$4 * 3 | 0) / 2 | 0, (var$7 * 2 | 0) + 1 | 0);
                                var$8 = $charClass.$data.data;
                                var$9 = $rt_createIntArray(var$4);
                                var$10 = var$9.data;
                                var$4 = jl_Math_min(var$4, var$8.length);
                                var$7 = 0;
                                while (var$7 < var$4) {
                                    var$10[var$7] = var$8[var$7];
                                    var$7 = var$7 + 1 | 0;
                                }
                                $charClass.$data = var$9;
                            }
                            $charClass.$length1 = $to;
                        }
                        if (var$5 != var$6) {
                            var$9 = $charClass.$data.data;
                            var$9[var$5] = var$9[var$5] | ju_BitSet_trailingZeroBits($charClass, $from);
                            $from = var$5 + 1 | 0;
                            while ($from < var$6) {
                                $charClass.$data.data[$from] = (-1);
                                $from = $from + 1 | 0;
                            }
                            if ($to & 31) {
                                var$9 = $charClass.$data.data;
                                var$9[var$6] = var$9[var$6] | ju_BitSet_trailingOneBits($charClass, $to);
                            }
                        } else {
                            var$9 = $charClass.$data.data;
                            var$9[var$5] = var$9[var$5] | ju_BitSet_trailingZeroBits($charClass, $from) & ju_BitSet_trailingOneBits($charClass, $to);
                        }
                    }
                    break a;
                }
            }
            $charClass = new jl_IndexOutOfBoundsException;
            jl_RuntimeException__init_($charClass);
            $rt_throw($charClass);
        }
        $charClass.$bits.$set1($from, $to);
    }
},
jur_PatternFactory_rangeSet = $chars => {
    let var$2;
    var$2 = new jur_RangeSet;
    jur_LeafSet__init_(var$2);
    var$2.$chars = $chars;
    var$2.$alt0 = $chars.$alt;
    return var$2;
},
jur_PatternFactory_dotSet = $lt => {
    let var$2;
    var$2 = new jur_DotSet;
    jur_LeafSet__init_(var$2);
    var$2.$lt = $lt;
    return var$2;
},
jur_PatternFactory_finalSet = () => {
    let var$1;
    var$1 = new jur_FinalSet;
    jur_FSet_$callClinit();
    jur_AbstractSet__init_(var$1);
    var$1.$groupIndex0 = 0;
    return var$1;
},
jur_PatternFactory_singleSet = ($kid, $fSet) => {
    let var$3;
    var$3 = new jur_SingleSet;
    jur_AbstractSet__init_(var$3);
    var$3.$kid = $kid;
    var$3.$fSet = $fSet;
    var$3.$groupIndex = $fSet.$groupIndex0;
    return var$3;
},
jl_Iterable = $rt_classWithoutFields(0),
ju_Collection = $rt_classWithoutFields(0),
ju_AbstractCollection = $rt_classWithoutFields(),
ju_AbstractCollection_toArray = ($this, $a) => {
    let var$2, $i, $i_0, var$5, var$6;
    var$2 = $a.data;
    $i = $this.$size0;
    $i_0 = var$2.length;
    if ($i_0 >= $i)
        while ($i < $i_0) {
            var$2[$i] = null;
            $i = $i + 1 | 0;
        }
    else
        $a = jlr_Array_newInstance(jl_Class_getComponentType(jl_Object_getClass($a)), $i);
    $i_0 = 0;
    var$5 = ju_AbstractList_iterator($this);
    while (ju_AbstractList$1_hasNext(var$5)) {
        var$2 = $a.data;
        var$6 = $i_0 + 1 | 0;
        var$2[$i_0] = ju_AbstractList$1_next(var$5);
        $i_0 = var$6;
    }
    return $a;
},
ju_AbstractCollection_addAll = ($this, $c) => {
    let $changed, var$3;
    $changed = 0;
    var$3 = ju_AbstractList_iterator($c);
    while (ju_AbstractList$1_hasNext(var$3)) {
        $c = ju_AbstractList$1_next(var$3);
        if (ju_ArrayList_add($this, $c)) {
            $changed = 1;
            continue;
        }
    }
    return $changed;
},
ju_SequencedCollection = $rt_classWithoutFields(0),
ju_List = $rt_classWithoutFields(0);
function ju_AbstractList() {
    ju_AbstractCollection.call(this);
    this.$modCount = 0;
}
let ju_AbstractList_iterator = $this => {
    let var$1;
    var$1 = new ju_AbstractList$1;
    var$1.$this$0 = $this;
    var$1.$modCount1 = $this.$modCount;
    var$1.$size1 = $this.$size0;
    var$1.$removeIndex = (-1);
    return var$1;
},
ju_RandomAccess = $rt_classWithoutFields(0);
function ju_ArrayList() {
    let a = this; ju_AbstractList.call(a);
    a.$array = null;
    a.$size0 = 0;
}
let ju_ArrayList__init_0 = $this => {
    $this.$array = $rt_createArray(jl_Object, 10);
},
ju_ArrayList__init_ = () => {
    let var_0 = new ju_ArrayList();
    ju_ArrayList__init_0(var_0);
    return var_0;
},
ju_ArrayList_get = ($this, $index) => {
    ju_ArrayList_checkIndex($this, $index);
    return $this.$array.data[$index];
},
ju_ArrayList_size = $this => {
    return $this.$size0;
},
ju_ArrayList_add = ($this, $element) => {
    let var$2, var$3, var$4, var$5;
    var$2 = $this.$size0 + 1 | 0;
    var$3 = $this.$array.data.length;
    if (var$3 < var$2) {
        var$2 = var$3 < 1073741823 ? jl_Math_max(var$2, jl_Math_max(var$3 * 2 | 0, 5)) : 2147483647;
        $this.$array = ju_Arrays_copyOf0($this.$array, var$2);
    }
    var$4 = $this.$array.data;
    var$5 = $this.$size0;
    $this.$size0 = var$5 + 1 | 0;
    var$4[var$5] = $element;
    $this.$modCount = $this.$modCount + 1 | 0;
    return 1;
},
ju_ArrayList_checkIndex = ($this, $index) => {
    let var$2;
    if ($index >= 0 && $index < $this.$size0)
        return;
    var$2 = new jl_IndexOutOfBoundsException;
    jl_RuntimeException__init_(var$2);
    $rt_throw(var$2);
},
ju_ArrayList_toString = $this => {
    let $i, $length, $buffer, var$4;
    $i = $this.$size0;
    if ($i) {
        $length = $i - 1 | 0;
        $buffer = new jl_StringBuilder;
        jl_AbstractStringBuilder__init_0($buffer, $i * 16 | 0);
        jl_AbstractStringBuilder_append0($buffer, 91);
        $i = 0;
        while ($i < $length) {
            var$4 = $this.$array.data;
            jl_AbstractStringBuilder_append1($buffer, var$4[$i] === $this ? $rt_s(257) : var$4[$i]);
            jl_AbstractStringBuilder_append($buffer, $rt_s(68));
            $i = $i + 1 | 0;
        }
        var$4 = $this.$array.data;
        jl_AbstractStringBuilder_append1($buffer, var$4[$length] === $this ? $rt_s(257) : var$4[$length]);
        jl_AbstractStringBuilder_append0($buffer, 93);
        return jl_AbstractStringBuilder_toString($buffer);
    }
    return $rt_s(258);
},
csm_NdSolve$Utils = $rt_classWithoutFields(),
csm_NdSolve$Utils_clamp = ($x, $a, $b) => {
    if ($x > $a)
        $a = $x >= $b ? $b : $x;
    return $a;
},
csm_NdSolve$Utils_histogram = ($n, $index) => {
    let $hist, var$4, $i, var$6;
    $hist = $rt_createIntArray($n);
    var$4 = $hist.data;
    $i = 0;
    while (true) {
        var$6 = $index.data;
        if ($i >= var$6.length)
            break;
        $n = var$6[$i];
        var$4[$n] = var$4[$n] + 1 | 0;
        $i = $i + 1 | 0;
    }
    return $hist;
},
csm_NdSolve$Utils_coordsToIndex = ($n, $coords) => {
    let var$3, $index, var$5, $i;
    $coords = $coords.data;
    var$3 = $coords.length;
    $index = $rt_createIntArray(var$3);
    var$5 = $index.data;
    $i = 0;
    while ($i < var$3) {
        var$5[$i] = (($coords[$i] + $n | 0) + 1 | 0) / 2 | 0;
        $i = $i + 1 | 0;
    }
    return $index;
},
csm_NdSolve$Utils_indexToCoords = ($n, $index) => {
    let var$3, $coords, var$5, $i, var$7;
    $index = $index.data;
    var$3 = $index.length;
    $coords = $rt_createIntArray(var$3);
    var$5 = $coords.data;
    $i = 0;
    var$7 = $n + 1 | 0;
    while ($i < var$3) {
        var$5[$i] = (2 * $index[$i] | 0) - var$7 | 0;
        $i = $i + 1 | 0;
    }
    return $coords;
},
csm_NdSolve$Utils_indexsToCoordss = ($n, $index) => {
    let $indexs, var$4, var$5, $coordss, $i;
    if (jl_Object_getClass($index) !== $rt_cls($rt_arraycls($rt_intcls))) {
        $indexs = $index;
        var$4 = $indexs.data;
        $index = jl_Class_getComponentType(jl_Object_getClass($indexs));
        var$5 = var$4.length;
        $coordss = jlr_Array_newInstance($index, var$5);
        $i = 0;
        while ($i < var$5) {
            $coordss.data[$i] = csm_NdSolve$Utils_indexsToCoordss($n, var$4[$i]);
            $i = $i + 1 | 0;
        }
        return $coordss;
    }
    return csm_NdSolve$Utils_indexToCoords($n, $index);
},
csm_NdSolve$Utils_areOnSameCubie = ($n, $A, $B) => {
    let $i, var$5, var$6;
    $i = 0;
    while (true) {
        var$5 = $A.data;
        if ($i >= var$5.length)
            break;
        var$6 = $B.data;
        if (csm_NdSolve$Utils_clamp(var$5[$i], 1, $n) != csm_NdSolve$Utils_clamp(var$6[$i], 1, $n))
            return 0;
        $i = $i + 1 | 0;
    }
    return 1;
};
function ji_Writer() {
    jl_Object.call(this);
    this.$lock = null;
}
function ji_PrintWriter() {
    let a = this; ji_Writer.call(a);
    a.$out0 = null;
    a.$ioError = 0;
    a.$autoflush = 0;
}
let ji_PrintWriter__init_0 = ($this, $wr, $autoflush) => {
    if ($wr === null) {
        $wr = new jl_NullPointerException;
        jl_RuntimeException__init_($wr);
        $rt_throw($wr);
    }
    $this.$lock = $wr;
    $this.$autoflush = $autoflush;
    $this.$out0 = $wr;
},
ji_PrintWriter__init_ = (var_0, var_1) => {
    let var_2 = new ji_PrintWriter();
    ji_PrintWriter__init_0(var_2, var_0, var_1);
    return var_2;
},
ji_PrintWriter_flush = $this => {
    let var$1, $$je;
    a: {
        var$1 = $this.$out0;
        if (var$1 !== null)
            try {
                var$1.$flush();
                break a;
            } catch ($$e) {
                $$je = $rt_wrapException($$e);
                if ($$je instanceof ji_IOException) {
                    ji_PrintWriter_setError($this);
                    break a;
                } else {
                    throw $$e;
                }
            }
        ji_PrintWriter_setError($this);
    }
},
ji_PrintWriter_print = ($this, $str) => {
    let var$2, var$3, $$je;
    if ($str === null)
        $str = jl_String_valueOf(null);
    a: {
        var$2 = jl_String_toCharArray($str);
        var$3 = var$2.data.length;
        $str = $this.$out0;
        if ($str !== null)
            try {
                $str.$write(var$2, 0, var$3);
                break a;
            } catch ($$e) {
                $$je = $rt_wrapException($$e);
                if ($$je instanceof ji_IOException) {
                    ji_PrintWriter_setError($this);
                    break a;
                } else {
                    throw $$e;
                }
            }
        ji_PrintWriter_setError($this);
    }
},
ji_PrintWriter_println0 = $this => {
    ji_PrintWriter_print($this, $rt_s(256));
    if ($this.$autoflush)
        ji_PrintWriter_flush($this);
},
ji_PrintWriter_println = ($this, $str) => {
    ji_PrintWriter_print($this, $str);
    ji_PrintWriter_println0($this);
},
ji_PrintWriter_setError = $this => {
    $this.$ioError = 1;
},
otcic_JSStderrPrintStream = $rt_classWithoutFields(otcic_JsConsolePrintStream),
otcic_JSStderrPrintStream_print = ($this, $s) => {
    if ($s === null)
        $s = $rt_s(1);
    $rt_putStderr($rt_ustr($s));
};
function jur_MatchResultImpl() {
    let a = this; jl_Object.call(a);
    a.$groupBounds = null;
    a.$consumers = null;
    a.$compQuantCounters = null;
    a.$string0 = null;
    a.$groupCount = 0;
    a.$valid = 0;
    a.$leftBound0 = 0;
    a.$rightBound = 0;
    a.$startIndex = 0;
    a.$transparentBounds = 0;
    a.$anchoringBounds = 0;
    a.$hitEnd = 0;
    a.$previousMatch = 0;
    a.$mode = 0;
    a.$namedGroups0 = null;
}
let jur_MatchResultImpl_end = $this => {
    return jur_MatchResultImpl_end0($this, 0);
},
jur_MatchResultImpl_end0 = ($this, $group) => {
    jur_MatchResultImpl_checkGroup($this, $group);
    return $this.$groupBounds.data[($group * 2 | 0) + 1 | 0];
},
jur_MatchResultImpl_start = ($this, $group) => {
    jur_MatchResultImpl_checkGroup($this, $group);
    return $this.$groupBounds.data[$group * 2 | 0];
},
jur_MatchResultImpl_checkGroup = ($this, $group) => {
    let var$2;
    if ($this.$valid) {
        if ($group >= 0 && $group < $this.$groupCount)
            return;
        var$2 = new jl_IndexOutOfBoundsException;
        jl_Throwable__init_(var$2, jl_String_valueOf0($group));
        $rt_throw(var$2);
    }
    var$2 = new jl_IllegalStateException;
    jl_RuntimeException__init_(var$2);
    $rt_throw(var$2);
},
jur_MatchResultImpl_reset = ($this, $newSequence, $leftBound, $rightBound) => {
    $this.$valid = 0;
    $this.$mode = 2;
    ju_Arrays_fill($this.$groupBounds, (-1));
    ju_Arrays_fill($this.$consumers, (-1));
    if ($newSequence !== null)
        $this.$string0 = $newSequence;
    if ($leftBound >= 0) {
        $this.$leftBound0 = $leftBound;
        $this.$rightBound = $rightBound;
    }
    $this.$startIndex = $this.$leftBound0;
},
jlr_Array = $rt_classWithoutFields(),
jlr_Array_getLength = $array => {
    let $cls;
    $cls = (jl_Object_getClass($array)).$classInfo;
    if ($cls[$rt_meta].itemType === null) {
        $array = new jl_IllegalArgumentException;
        jl_RuntimeException__init_($array);
        $rt_throw($array);
    }
    return $rt_arrayLength($array);
},
jlr_Array_newInstance = ($componentType, $length) => {
    if ($componentType !== null) {
        if ($componentType !== $rt_cls($rt_voidcls)) {
            if ($length >= 0)
                return otrr_ClassInfo_newArrayInstance($componentType.$classInfo, $length);
            $componentType = new jl_NegativeArraySizeException;
            jl_RuntimeException__init_($componentType);
            $rt_throw($componentType);
        }
        $componentType = new jl_IllegalArgumentException;
        jl_RuntimeException__init_($componentType);
        $rt_throw($componentType);
    }
    $componentType = new jl_NullPointerException;
    jl_RuntimeException__init_($componentType);
    $rt_throw($componentType);
},
jlr_Array_get = ($array, $index) => {
    if ($index >= 0 && $index < jlr_Array_getLength($array))
        return $rt_arrayGet((jl_Object_getClass($array)).$classInfo, $array, $index);
    $array = new jl_ArrayIndexOutOfBoundsException;
    jl_RuntimeException__init_($array);
    $rt_throw($array);
},
jlr_Array_set = ($array, $index, $value) => {
    if ($index >= 0 && $index < jlr_Array_getLength($array)) {
        $rt_arrayPut((jl_Object_getClass($array)).$classInfo, $array, $index, $value);
        return;
    }
    $array = new jl_ArrayIndexOutOfBoundsException;
    jl_RuntimeException__init_($array);
    $rt_throw($array);
};
function jur_AbstractSet() {
    let a = this; jl_Object.call(a);
    a.$next0 = null;
    a.$index0 = null;
}
let jur_AbstractSet_counter = 0,
jur_AbstractSet__init_ = $this => {
    let var$1;
    var$1 = jur_AbstractSet_counter;
    jur_AbstractSet_counter = var$1 + 1 | 0;
    $this.$index0 = jl_Integer_toString(var$1);
},
jur_AbstractSet_find = ($this, $stringIndex, $testString, $matchResult) => {
    let $length;
    $length = $matchResult.$rightBound;
    while (true) {
        if ($stringIndex > $length)
            return (-1);
        if ($this.$matches($stringIndex, $testString, $matchResult) >= 0)
            break;
        $stringIndex = $stringIndex + 1 | 0;
    }
    return $stringIndex;
},
jur_AbstractSet__clinit_ = () => {
    jur_AbstractSet_counter = 1;
};
function jur_StateMachineSet() {
    let a = this; jur_AbstractSet.call(a);
    a.$bounds = null;
    a.$transitions = null;
    a.$segmentCount = 0;
    a.$startState = 0;
    a.$firstAccepting = 0;
    a.$mode0 = 0;
    a.$fallback = null;
    a.$asciiTransitions = null;
}
let jur_StateMachineSet_matches = ($this, $stringIndex, $testString, $matchResult) => {
    let $rightBound, $acceptingOffset, $offset, $index, $result, $nextState;
    if ($this.$mode0 != 1) {
        $rightBound = $matchResult.$rightBound;
        $acceptingOffset = ($this.$firstAccepting - 1 | 0) << 7;
        $offset = ($this.$startState - 1 | 0) << 7;
        $index = $stringIndex;
        while (true) {
            if ($offset >= $acceptingOffset) {
                $acceptingOffset = $index;
                a: {
                    while (true) {
                        $result = $rt_compare($acceptingOffset, $rightBound);
                        if ($result >= 0)
                            break a;
                        $nextState = jur_StateMachineSet_transition($this, $offset, jl_String_charAt($testString, $acceptingOffset));
                        if (!$nextState)
                            break a;
                        if ($nextState == 65535)
                            break;
                        $offset = ($nextState - 1 | 0) << 7;
                        $acceptingOffset = $acceptingOffset + 1 | 0;
                    }
                    return $this.$fallback.$matches($stringIndex, $testString, $matchResult);
                }
                if ($result >= 0 && jur_StateMachineSet_hasTransitions($this, $offset))
                    $matchResult.$hitEnd = 1;
                if ($this.$mode0 != 2) {
                    while (true) {
                        if ($acceptingOffset < $index)
                            return (-1);
                        $result = $this.$next0.$matches($acceptingOffset, $testString, $matchResult);
                        if ($result >= 0)
                            break;
                        $acceptingOffset = $acceptingOffset + (-1) | 0;
                    }
                    return $result;
                }
                return $this.$next0.$matches($acceptingOffset, $testString, $matchResult);
            }
            if ($index >= $rightBound) {
                if (jur_StateMachineSet_hasTransitions($this, $offset))
                    $matchResult.$hitEnd = 1;
                return (-1);
            }
            $nextState = jur_StateMachineSet_transition($this, $offset, jl_String_charAt($testString, $index));
            if (!$nextState)
                break;
            if ($nextState == 65535)
                return $this.$fallback.$matches($stringIndex, $testString, $matchResult);
            $offset = ($nextState - 1 | 0) << 7;
            $index = $index + 1 | 0;
        }
        return (-1);
    }
    $index = $matchResult.$rightBound;
    $offset = ($this.$firstAccepting - 1 | 0) << 7;
    $rightBound = ($this.$startState - 1 | 0) << 7;
    b: {
        while (true) {
            if ($rightBound >= $offset) {
                $nextState = $this.$next0.$matches($stringIndex, $testString, $matchResult);
                if ($nextState >= 0)
                    break;
            }
            if ($stringIndex >= $index) {
                if (jur_StateMachineSet_hasTransitions($this, $rightBound))
                    $matchResult.$hitEnd = 1;
                $nextState = (-1);
                break b;
            }
            $nextState = jur_StateMachineSet_transition($this, $rightBound, jl_String_charAt($testString, $stringIndex));
            if (!$nextState) {
                $nextState = (-1);
                break b;
            }
            $rightBound = ($nextState - 1 | 0) << 7;
            $stringIndex = $stringIndex + 1 | 0;
        }
    }
    return $nextState;
},
jur_StateMachineSet_transition = ($this, $offset, $c) => {
    if ($c >= 128)
        return $this.$transitions.data[$rt_imul($offset >> 7, $this.$segmentCount) + jur_StateMachineSet_findSegment($this, $c) | 0];
    return $this.$asciiTransitions.data[$offset + $c | 0];
},
jur_StateMachineSet_findSegment = ($this, $c) => {
    let $low, var$3, $high, $high_0;
    $low = 0;
    var$3 = $this.$bounds.data;
    $high = var$3.length;
    while ($low < $high) {
        $high_0 = ($low + $high | 0) >>> 1 | 0;
        if (var$3[$high_0] <= $c) {
            $low = $high_0 + 1 | 0;
            $high_0 = $high;
        }
        $high = $high_0;
    }
    return $low;
},
jur_StateMachineSet_hasTransitions = ($this, $offset) => {
    let var$2, $row, $i;
    $offset = $offset >> 7;
    var$2 = $this.$segmentCount;
    $row = $rt_imul($offset, var$2);
    $i = 0;
    while ($i < var$2) {
        if ($this.$transitions.data[$row + $i | 0])
            return 1;
        $i = $i + 1 | 0;
    }
    return 0;
};
function jur_FSet() {
    jur_AbstractSet.call(this);
    this.$groupIndex0 = 0;
}
let jur_FSet_posFSet = null,
jur_FSet_$callClinit = () => {
    jur_FSet_$callClinit = $rt_eraseClinit(jur_FSet);
    jur_FSet__clinit_();
},
jur_FSet__clinit_ = () => {
    let var$1;
    var$1 = new jur_FSet$PossessiveFSet;
    jur_AbstractSet__init_(var$1);
    jur_FSet_posFSet = var$1;
},
jur_FinalSet = $rt_classWithoutFields(jur_FSet),
jur_FinalSet_matches = ($this, $stringIndex, $testString, $matchResult) => {
    if ($matchResult.$mode != 1 && $stringIndex != $matchResult.$rightBound)
        return (-1);
    $matchResult.$valid = 1;
    $matchResult.$groupBounds.data[1] = $stringIndex;
    return $stringIndex;
};
function jur_JointSet() {
    let a = this; jur_AbstractSet.call(a);
    a.$fSet = null;
    a.$groupIndex = 0;
}
function jur_SingleSet() {
    jur_JointSet.call(this);
    this.$kid = null;
}
let ju_Collections = $rt_classWithoutFields(),
ju_Collections_EMPTY_SET = null,
ju_Collections_EMPTY_MAP = null,
ju_Collections_EMPTY_LIST = null,
ju_Collections_EMPTY_ITERATOR = null,
ju_Collections_EMPTY_LIST_ITERATOR = null,
ju_Collections_reverseOrder = null,
ju_Collections__clinit_ = () => {
    ju_Collections_EMPTY_SET = new ju_Collections$1;
    ju_Collections_EMPTY_MAP = new ju_Collections$2;
    ju_Collections_EMPTY_LIST = new ju_Collections$3;
    ju_Collections_EMPTY_ITERATOR = new ju_Collections$4;
    ju_Collections_EMPTY_LIST_ITERATOR = new ju_Collections$5;
    ju_Collections_reverseOrder = new ju_Collections$_clinit_$lambda$_59_0;
},
jl_IllegalArgumentException = $rt_classWithoutFields(jl_RuntimeException),
jl_IllegalArgumentException__init_ = $this => {
    jl_RuntimeException__init_($this);
},
jl_IllegalArgumentException__init_0 = () => {
    let var_0 = new jl_IllegalArgumentException();
    jl_IllegalArgumentException__init_(var_0);
    return var_0;
},
jl_NumberFormatException = $rt_classWithoutFields(jl_IllegalArgumentException),
jur_SpecialToken = $rt_classWithoutFields();
function jur_AbstractCharClass() {
    let a = this; jur_SpecialToken.call(a);
    a.$alt = 0;
    a.$altSurrogates = 0;
    a.$lowHighSurrogates = null;
    a.$mayContainSupplCodepoints0 = 0;
}
let jur_AbstractCharClass_charClasses = null,
jur_AbstractCharClass__clinit_ = () => {
    jur_AbstractCharClass_charClasses = new jur_AbstractCharClass$PredefinedCharacterClasses;
};
function jur_CharClass$BitSetCharClass() {
    jur_AbstractCharClass.call(this);
    this.$bs = null;
}
function ju_BitSet() {
    let a = this; jl_Object.call(a);
    a.$data = null;
    a.$length1 = 0;
}
let ju_BitSet_trailingZeroBits = ($this, $num) => {
    return (-1) << ($num % 32 | 0);
},
ju_BitSet_trailingOneBits = ($this, $num) => {
    $num = $num % 32 | 0;
    return $num ? (-1) >>> (32 - $num | 0) | 0 : 0;
};
function jur_CharClass() {
    jur_AbstractCharClass.call(this);
    this.$bits = null;
}
function jur_LeafSet() {
    jur_AbstractSet.call(this);
    this.$charCount = 0;
}
let jur_LeafSet__init_ = $this => {
    jur_AbstractSet__init_($this);
    $this.$charCount = 1;
},
jur_LeafSet_matches = ($this, $stringIndex, $testString, $matchResult) => {
    let $shift;
    if (($stringIndex + $this.$charCount | 0) <= $matchResult.$rightBound) {
        $shift = $this.$accepts($stringIndex, $testString, $matchResult);
        if ($shift >= 0)
            return $this.$next0.$matches($stringIndex + $shift | 0, $testString, $matchResult);
        return (-1);
    }
    $matchResult.$hitEnd = 1;
    return (-1);
},
jur_LeafSet_charCount = $this => {
    return $this.$charCount;
};
function jur_RangeSet() {
    let a = this; jur_LeafSet.call(a);
    a.$chars = null;
    a.$alt0 = 0;
}
let jur_RangeSet_accepts = ($this, $strIndex, $testString, $matchResult) => {
    let var$4, var$5, var$6;
    $matchResult = $this.$chars;
    $strIndex = jl_String_charAt($testString, $strIndex);
    $testString = $matchResult;
    var$4 = $testString.$alt;
    $testString = $testString.$bs;
    if ($strIndex >= 0) {
        var$5 = $strIndex / 32 | 0;
        var$6 = $testString.$data.data;
        return var$4 ^ (var$5 < var$6.length && var$6[var$5] & 1 << ($strIndex % 32 | 0) ? 1 : 0) ? 1 : (-1);
    }
    $testString = new jl_IndexOutOfBoundsException;
    jl_RuntimeException__init_($testString);
    $rt_throw($testString);
},
ju_Arrays = $rt_classWithoutFields(),
ju_Arrays_copyOf = ($array, $length) => {
    let $result, var$4, $sz, $i;
    $array = $array.data;
    $result = $rt_createByteArray($length);
    var$4 = $result.data;
    $sz = jl_Math_min($length, $array.length);
    $i = 0;
    while ($i < $sz) {
        var$4[$i] = $array[$i];
        $i = $i + 1 | 0;
    }
    return $result;
},
ju_Arrays_copyOf0 = ($original, $newLength) => {
    let var$3, $result, $sz, $i;
    var$3 = $original.data;
    $result = jlr_Array_newInstance(jl_Class_getComponentType(jl_Object_getClass($original)), $newLength);
    $sz = jl_Math_min($newLength, var$3.length);
    $i = 0;
    while ($i < $sz) {
        $result.data[$i] = var$3[$i];
        $i = $i + 1 | 0;
    }
    return $result;
},
ju_Arrays_fill = ($a, $val) => {
    let var$3, var$4, var$5, var$6;
    $a = $a.data;
    var$3 = 0;
    var$4 = $a.length;
    if (var$3 <= var$4) {
        while (var$3 < var$4) {
            var$5 = var$3 + 1 | 0;
            $a[var$3] = $val;
            var$3 = var$5;
        }
        return;
    }
    var$6 = new jl_IllegalArgumentException;
    jl_RuntimeException__init_(var$6);
    $rt_throw(var$6);
};
function jur_Matcher$1() {
    let a = this; jl_Object.call(a);
    a.$grN = 0;
    a.$val$gr = 0;
    a.$this$01 = null;
}
let jur_Matcher$1__init_0 = ($this, $this$0, var$2) => {
    $this.$this$01 = $this$0;
    $this.$val$gr = var$2;
    $this.$grN = var$2;
},
jur_Matcher$1__init_ = (var_0, var_1) => {
    let var_2 = new jur_Matcher$1();
    jur_Matcher$1__init_0(var_2, var_0, var_1);
    return var_2;
},
jur_Matcher$1_toString = $this => {
    return jur_Matcher_group($this.$this$01, $this.$grN);
},
jnc_Charset = $rt_classWithoutFields(),
jl_ArrayIndexOutOfBoundsException = $rt_classWithoutFields(jl_IndexOutOfBoundsException),
jur_AbstractLineTerminator = $rt_classWithoutFields(),
jur_AbstractLineTerminator_unixLT = null,
jur_AbstractLineTerminator_unicodeLT = null;
function jur_DotSet() {
    jur_LeafSet.call(this);
    this.$lt = null;
}
let jur_DotSet_accepts = ($this, $stringIndex, $testString, $matchResult) => {
    let var$4, var$5;
    a: {
        var$4 = $matchResult.$rightBound;
        $testString = $testString;
        var$5 = jl_String_charAt($testString, $stringIndex);
        if (jl_Character_isHighSurrogate(var$5)) {
            $stringIndex = $stringIndex + 1 | 0;
            if ($stringIndex < var$4) {
                $stringIndex = jl_String_charAt($testString, $stringIndex);
                if (jl_Character_isLowSurrogate($stringIndex)) {
                    $stringIndex = $this.$lt.$isLineTerminator(((var$5 & 1023) << 10 | $stringIndex & 1023) + 65536 | 0) ? (-1) : 2;
                    break a;
                }
            }
        }
        $stringIndex = $this.$lt.$isLineTerminator(var$5) ? (-1) : 1;
    }
    return $stringIndex;
},
jl_NullPointerException = $rt_classWithoutFields(jl_RuntimeException),
ju_Set = $rt_classWithoutFields(0),
ju_AbstractSet = $rt_classWithoutFields(ju_AbstractCollection),
ju_TemplateCollections$AbstractImmutableSet = $rt_classWithoutFields(ju_AbstractSet),
ju_Collections$1 = $rt_classWithoutFields(ju_TemplateCollections$AbstractImmutableSet),
ju_TemplateCollections$AbstractImmutableMap = $rt_classWithoutFields(ju_AbstractMap),
ju_Collections$2 = $rt_classWithoutFields(ju_TemplateCollections$AbstractImmutableMap),
ju_TemplateCollections$AbstractImmutableList = $rt_classWithoutFields(ju_AbstractList),
ju_Collections$3 = $rt_classWithoutFields(ju_TemplateCollections$AbstractImmutableList),
ju_Iterator = $rt_classWithoutFields(0),
ju_Collections$4 = $rt_classWithoutFields(),
ju_ListIterator = $rt_classWithoutFields(0),
ju_Collections$5 = $rt_classWithoutFields(),
ju_Collections$_clinit_$lambda$_59_0 = $rt_classWithoutFields(),
jl_NegativeArraySizeException = $rt_classWithoutFields(jl_RuntimeException),
jl_ArrayStoreException = $rt_classWithoutFields(jl_RuntimeException),
jur_AbstractLineTerminator$1 = $rt_classWithoutFields(jur_AbstractLineTerminator),
jur_AbstractLineTerminator$1_isLineTerminator = ($this, $ch) => {
    return $ch == 10 ? 1 : 0;
},
jur_AbstractLineTerminator$2 = $rt_classWithoutFields(jur_AbstractLineTerminator),
jur_AbstractLineTerminator$2_isLineTerminator = ($this, $ch) => {
    return $ch != 10 && $ch != 13 && $ch != 133 && ($ch | 1) != 8233 ? 0 : 1;
},
jur_FSet$PossessiveFSet = $rt_classWithoutFields(jur_AbstractSet),
jur_AbstractCharClass$PredefinedCharacterClasses = $rt_classWithoutFields(),
jur_AbstractCharClass$PredefinedCharacterClasses_space = null,
jur_AbstractCharClass$PredefinedCharacterClasses_digit = null,
jur_AbstractCharClass$PredefinedCharacterClasses_contents = null,
jur_AbstractCharClass$PredefinedCharacterClasses__clinit_ = () => {
    let var$1, var$2, var$3, var$4;
    jur_AbstractCharClass$PredefinedCharacterClasses_space = jur_AbstractCharClass$LazySpace__init_();
    jur_AbstractCharClass$PredefinedCharacterClasses_digit = jur_AbstractCharClass$LazyDigit__init_0();
    var$1 = $rt_createArray($rt_arraycls(jl_Object), 194);
    var$2 = var$1.data;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(259);
    var$4[1] = jur_AbstractCharClass$LazyLower__init_0();
    var$2[0] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(260);
    var$4[1] = jur_AbstractCharClass$LazyUpper__init_();
    var$2[1] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(261);
    var$4[1] = jur_AbstractCharClass$LazyASCII__init_();
    var$2[2] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(262);
    var$4[1] = jur_AbstractCharClass$LazyAlpha__init_();
    var$2[3] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(263);
    var$4[1] = jur_AbstractCharClass$PredefinedCharacterClasses_digit;
    var$2[4] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(264);
    var$4[1] = jur_AbstractCharClass$LazyAlnum__init_();
    var$2[5] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(265);
    var$4[1] = jur_AbstractCharClass$LazyPunct__init_0();
    var$2[6] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(266);
    var$4[1] = jur_AbstractCharClass$LazyGraph__init_();
    var$2[7] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(267);
    var$4[1] = jur_AbstractCharClass$LazyPrint__init_0();
    var$2[8] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(268);
    var$4[1] = jur_AbstractCharClass$LazyBlank__init_0();
    var$2[9] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(269);
    var$4[1] = jur_AbstractCharClass$LazyCntrl__init_();
    var$2[10] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(270);
    var$4[1] = jur_AbstractCharClass$LazyXDigit__init_();
    var$2[11] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(271);
    var$4[1] = jur_AbstractCharClass$LazyJavaLowerCase__init_0();
    var$2[12] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(272);
    var$4[1] = jur_AbstractCharClass$LazyJavaUpperCase__init_();
    var$2[13] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(273);
    var$4[1] = jur_AbstractCharClass$LazyJavaWhitespace__init_();
    var$2[14] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(274);
    var$4[1] = jur_AbstractCharClass$LazyJavaMirrored__init_();
    var$2[15] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(275);
    var$4[1] = jur_AbstractCharClass$LazyJavaDefined__init_();
    var$2[16] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(276);
    var$4[1] = jur_AbstractCharClass$LazyJavaDigit__init_();
    var$2[17] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(277);
    var$4[1] = jur_AbstractCharClass$LazyJavaIdentifierIgnorable__init_0();
    var$2[18] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(278);
    var$4[1] = jur_AbstractCharClass$LazyJavaISOControl__init_0();
    var$2[19] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(279);
    var$4[1] = jur_AbstractCharClass$LazyJavaJavaIdentifierPart__init_0();
    var$2[20] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(280);
    var$4[1] = jur_AbstractCharClass$LazyJavaJavaIdentifierStart__init_0();
    var$2[21] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(281);
    var$4[1] = jur_AbstractCharClass$LazyJavaLetter__init_();
    var$2[22] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(282);
    var$4[1] = jur_AbstractCharClass$LazyJavaLetterOrDigit__init_();
    var$2[23] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(283);
    var$4[1] = jur_AbstractCharClass$LazyJavaSpaceChar__init_();
    var$2[24] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(284);
    var$4[1] = jur_AbstractCharClass$LazyJavaTitleCase__init_();
    var$2[25] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(285);
    var$4[1] = jur_AbstractCharClass$LazyJavaUnicodeIdentifierPart__init_();
    var$2[26] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(286);
    var$4[1] = jur_AbstractCharClass$LazyJavaUnicodeIdentifierStart__init_0();
    var$2[27] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(287);
    var$4[1] = jur_AbstractCharClass$PredefinedCharacterClasses_space;
    var$2[28] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(288);
    var$4[1] = jur_AbstractCharClass$LazyWord__init_0();
    var$2[29] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(289);
    var$4[1] = jur_AbstractCharClass$LazyNonWord__init_();
    var$2[30] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(290);
    var$4[1] = jur_AbstractCharClass$PredefinedCharacterClasses_space;
    var$2[31] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(291);
    var$4[1] = jur_AbstractCharClass$LazyNonSpace__init_();
    var$2[32] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(292);
    var$4[1] = jur_AbstractCharClass$PredefinedCharacterClasses_digit;
    var$2[33] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(293);
    var$4[1] = jur_AbstractCharClass$LazyNonDigit__init_();
    var$2[34] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(294);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(0, 127);
    var$2[35] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(295);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(128, 255);
    var$2[36] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(296);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(256, 383);
    var$2[37] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(297);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(384, 591);
    var$2[38] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(298);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(592, 687);
    var$2[39] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(299);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(688, 767);
    var$2[40] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(300);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(768, 879);
    var$2[41] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(301);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(880, 1023);
    var$2[42] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(302);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(1024, 1279);
    var$2[43] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(303);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(1280, 1327);
    var$2[44] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(304);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(1328, 1423);
    var$2[45] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(305);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(1424, 1535);
    var$2[46] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(306);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(1536, 1791);
    var$2[47] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(307);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(1792, 1871);
    var$2[48] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(308);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(1872, 1919);
    var$2[49] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(309);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(1920, 1983);
    var$2[50] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(310);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(2304, 2431);
    var$2[51] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(311);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(2432, 2559);
    var$2[52] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(312);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(2560, 2687);
    var$2[53] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(313);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(2688, 2815);
    var$2[54] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(314);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(2816, 2943);
    var$2[55] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(315);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(2944, 3071);
    var$2[56] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(316);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(3072, 3199);
    var$2[57] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(317);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(3200, 3327);
    var$2[58] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(318);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(3328, 3455);
    var$2[59] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(319);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(3456, 3583);
    var$2[60] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(320);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(3584, 3711);
    var$2[61] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(321);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(3712, 3839);
    var$2[62] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(322);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(3840, 4095);
    var$2[63] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(323);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(4096, 4255);
    var$2[64] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(324);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(4256, 4351);
    var$2[65] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(325);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(4352, 4607);
    var$2[66] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(326);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(4608, 4991);
    var$2[67] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(327);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(4992, 5023);
    var$2[68] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(328);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(5024, 5119);
    var$2[69] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(329);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(5120, 5759);
    var$2[70] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(330);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(5760, 5791);
    var$2[71] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(331);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(5792, 5887);
    var$2[72] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(332);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(5888, 5919);
    var$2[73] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(333);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(5920, 5951);
    var$2[74] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(334);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(5952, 5983);
    var$2[75] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(335);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(5984, 6015);
    var$2[76] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(336);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(6016, 6143);
    var$2[77] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(337);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(6144, 6319);
    var$2[78] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(338);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(6400, 6479);
    var$2[79] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(339);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(6480, 6527);
    var$2[80] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(340);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(6528, 6623);
    var$2[81] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(341);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(6624, 6655);
    var$2[82] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(342);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(6656, 6687);
    var$2[83] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(343);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(7424, 7551);
    var$2[84] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(344);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(7552, 7615);
    var$2[85] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(345);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(7616, 7679);
    var$2[86] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(346);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(7680, 7935);
    var$2[87] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(347);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(7936, 8191);
    var$2[88] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(348);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(8192, 8303);
    var$2[89] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(349);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(8304, 8351);
    var$2[90] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(350);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(8352, 8399);
    var$2[91] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(351);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(8400, 8447);
    var$2[92] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(352);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(8448, 8527);
    var$2[93] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(353);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(8528, 8591);
    var$2[94] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(354);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(8592, 8703);
    var$2[95] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(355);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(8704, 8959);
    var$2[96] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(356);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(8960, 9215);
    var$2[97] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(357);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(9216, 9279);
    var$2[98] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(358);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(9280, 9311);
    var$2[99] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(359);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(9312, 9471);
    var$2[100] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(360);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(9472, 9599);
    var$2[101] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(361);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(9600, 9631);
    var$2[102] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(362);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(9632, 9727);
    var$2[103] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(363);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(9728, 9983);
    var$2[104] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(364);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(9984, 10175);
    var$2[105] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(365);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(10176, 10223);
    var$2[106] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(366);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(10224, 10239);
    var$2[107] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(367);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(10240, 10495);
    var$2[108] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(368);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(10496, 10623);
    var$2[109] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(369);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(10624, 10751);
    var$2[110] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(370);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(10752, 11007);
    var$2[111] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(371);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(11008, 11263);
    var$2[112] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(372);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(11264, 11359);
    var$2[113] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(373);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(11392, 11519);
    var$2[114] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(374);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(11520, 11567);
    var$2[115] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(375);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(11568, 11647);
    var$2[116] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(376);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(11648, 11743);
    var$2[117] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(377);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(11776, 11903);
    var$2[118] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(378);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(11904, 12031);
    var$2[119] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(379);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12032, 12255);
    var$2[120] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(380);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12272, 12287);
    var$2[121] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(381);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12288, 12351);
    var$2[122] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(382);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12352, 12447);
    var$2[123] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(383);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12448, 12543);
    var$2[124] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(384);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12544, 12591);
    var$2[125] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(385);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12592, 12687);
    var$2[126] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(386);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12688, 12703);
    var$2[127] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(387);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12704, 12735);
    var$2[128] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(388);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12736, 12783);
    var$2[129] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(389);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12784, 12799);
    var$2[130] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(390);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(12800, 13055);
    var$2[131] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(391);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(13056, 13311);
    var$2[132] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(392);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(13312, 19893);
    var$2[133] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(393);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(19904, 19967);
    var$2[134] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(394);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(19968, 40959);
    var$2[135] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(395);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(40960, 42127);
    var$2[136] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(396);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(42128, 42191);
    var$2[137] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(397);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(42752, 42783);
    var$2[138] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(398);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(43008, 43055);
    var$2[139] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(399);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(44032, 55203);
    var$2[140] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(400);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(55296, 56191);
    var$2[141] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(401);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(56192, 56319);
    var$2[142] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(402);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(56320, 57343);
    var$2[143] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(403);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(57344, 63743);
    var$2[144] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(404);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(63744, 64255);
    var$2[145] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(405);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(64256, 64335);
    var$2[146] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(406);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(64336, 65023);
    var$2[147] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(407);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(65024, 65039);
    var$2[148] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(408);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(65040, 65055);
    var$2[149] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(409);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(65056, 65071);
    var$2[150] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(410);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(65072, 65103);
    var$2[151] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(411);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(65104, 65135);
    var$2[152] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(412);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(65136, 65279);
    var$2[153] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(413);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(65280, 65519);
    var$2[154] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(414);
    var$4[1] = jur_AbstractCharClass$LazyRange__init_(0, 1114111);
    var$2[155] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(415);
    var$4[1] = jur_AbstractCharClass$LazySpecialsBlock__init_();
    var$2[156] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(416);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(0, 1);
    var$2[157] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(417);
    var$4[1] = jur_AbstractCharClass$LazyCategoryScope__init_(62, 1);
    var$2[158] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(418);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(1, 1);
    var$2[159] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(419);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(2, 1);
    var$2[160] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(420);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(3, 0);
    var$2[161] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(421);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(4, 0);
    var$2[162] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(422);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(5, 1);
    var$2[163] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(423);
    var$4[1] = jur_AbstractCharClass$LazyCategoryScope__init_(448, 1);
    var$2[164] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(424);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(6, 1);
    var$2[165] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(425);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(7, 0);
    var$2[166] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(426);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(8, 1);
    var$2[167] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(427);
    var$4[1] = jur_AbstractCharClass$LazyCategoryScope__init_(3584, 1);
    var$2[168] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(428);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(9, 1);
    var$2[169] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(429);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(10, 1);
    var$2[170] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(430);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(11, 1);
    var$2[171] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(431);
    var$4[1] = jur_AbstractCharClass$LazyCategoryScope__init_(28672, 0);
    var$2[172] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(432);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(12, 0);
    var$2[173] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(433);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(13, 0);
    var$2[174] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(434);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(14, 0);
    var$2[175] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(435);
    var$4[1] = jur_AbstractCharClass$LazyCategoryScope__init_2(983040, 1, 1);
    var$2[176] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(436);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(15, 0);
    var$2[177] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(437);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(16, 1);
    var$2[178] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(438);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(18, 1);
    var$2[179] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(439);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_2(19, 0, 1);
    var$2[180] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(440);
    var$4[1] = jur_AbstractCharClass$LazyCategoryScope__init_(1643118592, 1);
    var$2[181] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(441);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(20, 0);
    var$2[182] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(442);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(21, 0);
    var$2[183] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(443);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(22, 0);
    var$2[184] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(444);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(23, 0);
    var$2[185] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(445);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(24, 1);
    var$2[186] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(446);
    var$4[1] = jur_AbstractCharClass$LazyCategoryScope__init_(2113929216, 1);
    var$2[187] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(447);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(25, 1);
    var$2[188] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(448);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(26, 0);
    var$2[189] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(449);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(27, 0);
    var$2[190] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(450);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(28, 1);
    var$2[191] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(451);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(29, 0);
    var$2[192] = var$3;
    var$3 = $rt_createArray(jl_Object, 2);
    var$4 = var$3.data;
    var$4[0] = $rt_s(452);
    var$4[1] = jur_AbstractCharClass$LazyCategory__init_(30, 0);
    var$2[193] = var$3;
    jur_AbstractCharClass$PredefinedCharacterClasses_contents = var$1;
};
function otciu_UnicodeHelper$Range() {
    let a = this; jl_Object.call(a);
    a.$start3 = 0;
    a.$end1 = 0;
    a.$data0 = null;
}
let otciu_UnicodeHelper$Range__init_ = ($this, $start, $end, $data) => {
    $this.$start3 = $start;
    $this.$end1 = $end;
    $this.$data0 = $data;
},
otciu_UnicodeHelper$Range__init_0 = (var_0, var_1, var_2) => {
    let var_3 = new otciu_UnicodeHelper$Range();
    otciu_UnicodeHelper$Range__init_(var_3, var_0, var_1, var_2);
    return var_3;
},
otpp_ResourceAccessor = $rt_classWithoutFields(),
otciu_UnicodeHelper = $rt_classWithoutFields(),
otciu_UnicodeHelper_decodeByte = $c => {
    if ($c <= 92) {
        if ($c > 34)
            return (($c - 32 | 0) - 1 | 0) << 24 >> 24;
        return ($c - 32 | 0) << 24 >> 24;
    }
    return (($c - 32 | 0) - 2 | 0) << 24 >> 24;
},
otciu_UnicodeHelper_extractRle = $encoded => {
    let $ranges, var$3, $buffer, var$5, $index, $rangeIndex, $codePoint, $i, $pos, $b, $count, $j, var$14, $digit, $chunk;
    $ranges = $rt_createArray(otciu_UnicodeHelper$Range, 16384);
    var$3 = $ranges.data;
    $buffer = $rt_createByteArray(16384);
    var$5 = $buffer.data;
    $index = 0;
    $rangeIndex = 0;
    $codePoint = 0;
    $i = 0;
    a: while (true) {
        if ($i >= $encoded.$nativeString.length) {
            if ($index > 0) {
                $pos = $rangeIndex + 1 | 0;
                var$3[$rangeIndex] = otciu_UnicodeHelper$Range__init_0($codePoint, $codePoint + $index | 0, ju_Arrays_copyOf($buffer, $index));
            } else
                $pos = $rangeIndex;
            return ju_Arrays_copyOf0($ranges, $pos);
        }
        $b = otciu_UnicodeHelper_decodeByte(jl_String_charAt($encoded, $i));
        if ($b != 64) {
            if ($b >= 32) {
                $b = ($b - 32 | 0) << 24 >> 24;
                $i = $i + 1 | 0;
                $count = otciu_UnicodeHelper_decodeByte(jl_String_charAt($encoded, $i));
            } else
                $count = 1;
        } else {
            $i = $i + 1 | 0;
            $b = otciu_UnicodeHelper_decodeByte(jl_String_charAt($encoded, $i));
            $count = 0;
            $pos = 1;
            $j = 0;
            while ($j < 3) {
                $i = $i + 1 | 0;
                $count = $count | $rt_imul($pos, otciu_UnicodeHelper_decodeByte(jl_String_charAt($encoded, $i)));
                $pos = $pos * 64 | 0;
                $j = $j + 1 | 0;
            }
        }
        if (!$b && $count >= 128) {
            if ($index > 0) {
                $pos = $rangeIndex + 1 | 0;
                var$3[$rangeIndex] = otciu_UnicodeHelper$Range__init_0($codePoint, $codePoint + $index | 0, ju_Arrays_copyOf($buffer, $index));
                $rangeIndex = $pos;
            }
            $codePoint = $codePoint + ($index + $count | 0) | 0;
            $index = 0;
        } else
            while ($count > 0) {
                $pos = var$5.length;
                if ($index == $pos) {
                    $j = $rangeIndex + 1 | 0;
                    var$14 = new otciu_UnicodeHelper$Range;
                    $digit = $codePoint + $index | 0;
                    otciu_UnicodeHelper$Range__init_(var$14, $codePoint, $digit, ju_Arrays_copyOf($buffer, $index));
                    var$3[$rangeIndex] = var$14;
                    $codePoint = 0;
                } else {
                    $j = $rangeIndex;
                    $digit = $codePoint;
                    $codePoint = $index;
                }
                $chunk = jl_Math_min($count, $pos - $codePoint | 0);
                $index = $codePoint + $chunk | 0;
                if ($codePoint > $index)
                    break a;
                while ($codePoint < $index) {
                    $pos = $codePoint + 1 | 0;
                    var$5[$codePoint] = $b;
                    $codePoint = $pos;
                }
                $count = $count - $chunk | 0;
                $rangeIndex = $j;
                $codePoint = $digit;
            }
        $i = $i + 1 | 0;
    }
    $encoded = new jl_IllegalArgumentException;
    jl_RuntimeException__init_($encoded);
    $rt_throw($encoded);
},
jur_AbstractCharClass$LazyCharClass = $rt_classWithoutFields(),
jur_AbstractCharClass$LazySpace = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazySpace__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazySpace__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazySpace();
    jur_AbstractCharClass$LazySpace__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyDigit = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyDigit__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyDigit__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyDigit();
    jur_AbstractCharClass$LazyDigit__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyLower = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyLower__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyLower__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyLower();
    jur_AbstractCharClass$LazyLower__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyUpper = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyUpper__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyUpper__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyUpper();
    jur_AbstractCharClass$LazyUpper__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyASCII = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyASCII__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyASCII__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyASCII();
    jur_AbstractCharClass$LazyASCII__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyAlpha = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyAlpha__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyAlpha__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyAlpha();
    jur_AbstractCharClass$LazyAlpha__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyAlnum = $rt_classWithoutFields(jur_AbstractCharClass$LazyAlpha),
jur_AbstractCharClass$LazyAlnum__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyAlnum__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyAlnum();
    jur_AbstractCharClass$LazyAlnum__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyPunct = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyPunct__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyPunct__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyPunct();
    jur_AbstractCharClass$LazyPunct__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyGraph = $rt_classWithoutFields(jur_AbstractCharClass$LazyAlnum),
jur_AbstractCharClass$LazyGraph__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyGraph__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyGraph();
    jur_AbstractCharClass$LazyGraph__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyPrint = $rt_classWithoutFields(jur_AbstractCharClass$LazyGraph),
jur_AbstractCharClass$LazyPrint__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyPrint__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyPrint();
    jur_AbstractCharClass$LazyPrint__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyBlank = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyBlank__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyBlank__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyBlank();
    jur_AbstractCharClass$LazyBlank__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyCntrl = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyCntrl__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyCntrl__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyCntrl();
    jur_AbstractCharClass$LazyCntrl__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyXDigit = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyXDigit__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyXDigit__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyXDigit();
    jur_AbstractCharClass$LazyXDigit__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaLowerCase = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaLowerCase__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaLowerCase__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaLowerCase();
    jur_AbstractCharClass$LazyJavaLowerCase__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaUpperCase = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass);
let jur_AbstractCharClass$LazyJavaUpperCase__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaUpperCase__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaUpperCase();
    jur_AbstractCharClass$LazyJavaUpperCase__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaWhitespace = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaWhitespace__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaWhitespace__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaWhitespace();
    jur_AbstractCharClass$LazyJavaWhitespace__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaMirrored = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaMirrored__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaMirrored__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaMirrored();
    jur_AbstractCharClass$LazyJavaMirrored__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaDefined = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaDefined__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaDefined__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaDefined();
    jur_AbstractCharClass$LazyJavaDefined__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaDigit = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaDigit__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaDigit__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaDigit();
    jur_AbstractCharClass$LazyJavaDigit__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaIdentifierIgnorable = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaIdentifierIgnorable__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaIdentifierIgnorable__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaIdentifierIgnorable();
    jur_AbstractCharClass$LazyJavaIdentifierIgnorable__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaISOControl = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaISOControl__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaISOControl__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaISOControl();
    jur_AbstractCharClass$LazyJavaISOControl__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaJavaIdentifierPart = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaJavaIdentifierPart__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaJavaIdentifierPart__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaJavaIdentifierPart();
    jur_AbstractCharClass$LazyJavaJavaIdentifierPart__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaJavaIdentifierStart = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaJavaIdentifierStart__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaJavaIdentifierStart__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaJavaIdentifierStart();
    jur_AbstractCharClass$LazyJavaJavaIdentifierStart__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaLetter = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaLetter__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaLetter__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaLetter();
    jur_AbstractCharClass$LazyJavaLetter__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaLetterOrDigit = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaLetterOrDigit__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaLetterOrDigit__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaLetterOrDigit();
    jur_AbstractCharClass$LazyJavaLetterOrDigit__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaSpaceChar = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaSpaceChar__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaSpaceChar__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaSpaceChar();
    jur_AbstractCharClass$LazyJavaSpaceChar__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaTitleCase = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaTitleCase__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaTitleCase__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaTitleCase();
    jur_AbstractCharClass$LazyJavaTitleCase__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaUnicodeIdentifierPart = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaUnicodeIdentifierPart__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaUnicodeIdentifierPart__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaUnicodeIdentifierPart();
    jur_AbstractCharClass$LazyJavaUnicodeIdentifierPart__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyJavaUnicodeIdentifierStart = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyJavaUnicodeIdentifierStart__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyJavaUnicodeIdentifierStart__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyJavaUnicodeIdentifierStart();
    jur_AbstractCharClass$LazyJavaUnicodeIdentifierStart__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyWord = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazyWord__init_ = $this => {
    return;
},
jur_AbstractCharClass$LazyWord__init_0 = () => {
    let var_0 = new jur_AbstractCharClass$LazyWord();
    jur_AbstractCharClass$LazyWord__init_(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyNonWord = $rt_classWithoutFields(jur_AbstractCharClass$LazyWord),
jur_AbstractCharClass$LazyNonWord__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyNonWord__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyNonWord();
    jur_AbstractCharClass$LazyNonWord__init_0(var_0);
    return var_0;
};
let jur_AbstractCharClass$LazyNonSpace = $rt_classWithoutFields(jur_AbstractCharClass$LazySpace),
jur_AbstractCharClass$LazyNonSpace__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyNonSpace__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyNonSpace();
    jur_AbstractCharClass$LazyNonSpace__init_0(var_0);
    return var_0;
},
jur_AbstractCharClass$LazyNonDigit = $rt_classWithoutFields(jur_AbstractCharClass$LazyDigit),
jur_AbstractCharClass$LazyNonDigit__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazyNonDigit__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazyNonDigit();
    jur_AbstractCharClass$LazyNonDigit__init_0(var_0);
    return var_0;
};
function jur_AbstractCharClass$LazyRange() {
    let a = this; jur_AbstractCharClass$LazyCharClass.call(a);
    a.$start4 = 0;
    a.$end2 = 0;
}
let jur_AbstractCharClass$LazyRange__init_0 = ($this, $start, $end) => {
    $this.$start4 = $start;
    $this.$end2 = $end;
},
jur_AbstractCharClass$LazyRange__init_ = (var_0, var_1) => {
    let var_2 = new jur_AbstractCharClass$LazyRange();
    jur_AbstractCharClass$LazyRange__init_0(var_2, var_0, var_1);
    return var_2;
},
jur_AbstractCharClass$LazySpecialsBlock = $rt_classWithoutFields(jur_AbstractCharClass$LazyCharClass),
jur_AbstractCharClass$LazySpecialsBlock__init_0 = $this => {
    return;
},
jur_AbstractCharClass$LazySpecialsBlock__init_ = () => {
    let var_0 = new jur_AbstractCharClass$LazySpecialsBlock();
    jur_AbstractCharClass$LazySpecialsBlock__init_0(var_0);
    return var_0;
};
function jur_AbstractCharClass$LazyCategory() {
    let a = this; jur_AbstractCharClass$LazyCharClass.call(a);
    a.$category0 = 0;
    a.$mayContainSupplCodepoints = 0;
    a.$containsAllSurrogates = 0;
}
let jur_AbstractCharClass$LazyCategory__init_1 = ($this, $cat, $mayContainSupplCodepoints) => {
    $this.$mayContainSupplCodepoints = $mayContainSupplCodepoints;
    $this.$category0 = $cat;
},
jur_AbstractCharClass$LazyCategory__init_ = (var_0, var_1) => {
    let var_2 = new jur_AbstractCharClass$LazyCategory();
    jur_AbstractCharClass$LazyCategory__init_1(var_2, var_0, var_1);
    return var_2;
},
jur_AbstractCharClass$LazyCategory__init_0 = ($this, $cat, $mayContainSupplCodepoints, $containsAllSurrogates) => {
    $this.$containsAllSurrogates = $containsAllSurrogates;
    $this.$mayContainSupplCodepoints = $mayContainSupplCodepoints;
    $this.$category0 = $cat;
},
jur_AbstractCharClass$LazyCategory__init_2 = (var_0, var_1, var_2) => {
    let var_3 = new jur_AbstractCharClass$LazyCategory();
    jur_AbstractCharClass$LazyCategory__init_0(var_3, var_0, var_1, var_2);
    return var_3;
};
function jur_AbstractCharClass$LazyCategoryScope() {
    let a = this; jur_AbstractCharClass$LazyCharClass.call(a);
    a.$category = 0;
    a.$mayContainSupplCodepoints1 = 0;
    a.$containsAllSurrogates0 = 0;
}
let jur_AbstractCharClass$LazyCategoryScope__init_1 = ($this, $cat, $mayContainSupplCodepoints) => {
    $this.$mayContainSupplCodepoints1 = $mayContainSupplCodepoints;
    $this.$category = $cat;
},
jur_AbstractCharClass$LazyCategoryScope__init_ = (var_0, var_1) => {
    let var_2 = new jur_AbstractCharClass$LazyCategoryScope();
    jur_AbstractCharClass$LazyCategoryScope__init_1(var_2, var_0, var_1);
    return var_2;
},
jur_AbstractCharClass$LazyCategoryScope__init_0 = ($this, $cat, $mayContainSupplCodepoints, $containsAllSurrogates) => {
    $this.$containsAllSurrogates0 = $containsAllSurrogates;
    $this.$mayContainSupplCodepoints1 = $mayContainSupplCodepoints;
    $this.$category = $cat;
},
jur_AbstractCharClass$LazyCategoryScope__init_2 = (var_0, var_1, var_2) => {
    let var_3 = new jur_AbstractCharClass$LazyCategoryScope();
    jur_AbstractCharClass$LazyCategoryScope__init_0(var_3, var_0, var_1, var_2);
    return var_3;
};
function jl_Boolean() {
    jl_Object.call(this);
    this.$value2 = 0;
}
let jl_Boolean_TRUE = null,
jl_Boolean_FALSE = null,
jl_Boolean_TYPE = null,
jl_Boolean__init_0 = ($this, $value) => {
    $this.$value2 = $value;
},
jl_Boolean__init_ = var_0 => {
    let var_1 = new jl_Boolean();
    jl_Boolean__init_0(var_1, var_0);
    return var_1;
},
jl_Boolean_valueOf = $value => {
    return $value ? jl_Boolean_TRUE : jl_Boolean_FALSE;
},
jl_Boolean_toString = $this => {
    return $this.$value2 ? $rt_s(12) : $rt_s(13);
},
jl_Boolean__clinit_ = () => {
    jl_Boolean_TRUE = jl_Boolean__init_(1);
    jl_Boolean_FALSE = jl_Boolean__init_(0);
    jl_Boolean_TYPE = $rt_cls($rt_booleancls);
},
ju_Map$Entry = $rt_classWithoutFields(0);
function ju_MapEntry() {
    let a = this; jl_Object.call(a);
    a.$key = null;
    a.$value1 = null;
}
function ju_HashMap$1() {
    ju_AbstractSet.call(this);
    this.$this$00 = null;
}
let ju_HashMap$1_iterator = $this => {
    let var$1, var$2;
    var$1 = new ju_HashMap$KeyIterator;
    var$2 = $this.$this$00;
    var$1.$associatedMap = var$2;
    var$1.$expectedModCount = var$2.$modCount0;
    var$1.$futureEntry = null;
    return var$1;
},
ji_IOException = $rt_classWithoutFields(jl_Exception);
function ju_HashMap$HashEntry() {
    let a = this; ju_MapEntry.call(a);
    a.$origKeyHash = 0;
    a.$next1 = null;
}
let jl_IllegalStateException = $rt_classWithoutFields(jl_RuntimeException);
function ju_HashMap$AbstractMapIterator() {
    let a = this; jl_Object.call(a);
    a.$position = 0;
    a.$expectedModCount = 0;
    a.$futureEntry = null;
    a.$currentEntry = null;
    a.$prevEntry = null;
    a.$associatedMap = null;
}
let ju_HashMap$AbstractMapIterator_hasNext = $this => {
    let var$1, var$2;
    if ($this.$futureEntry === null) {
        while (true) {
            var$1 = $this.$position;
            var$2 = $this.$associatedMap.$elementData.data;
            if (var$1 >= var$2.length)
                break;
            if (var$2[var$1] !== null)
                return 1;
            $this.$position = var$1 + 1 | 0;
        }
        return 0;
    }
    return 1;
},
ju_HashMap$KeyIterator = $rt_classWithoutFields(ju_HashMap$AbstractMapIterator),
ju_HashMap$KeyIterator_next = $this => {
    let var$1, var$2, var$3, var$4;
    if ($this.$expectedModCount == $this.$associatedMap.$modCount0) {
        if (ju_HashMap$AbstractMapIterator_hasNext($this)) {
            var$1 = $this.$futureEntry;
            if (var$1 !== null) {
                var$2 = $this.$currentEntry;
                if (var$2 !== null)
                    $this.$prevEntry = var$2;
                $this.$currentEntry = var$1;
                $this.$futureEntry = var$1.$next1;
            } else {
                var$3 = $this.$associatedMap.$elementData.data;
                var$4 = $this.$position;
                $this.$position = var$4 + 1 | 0;
                var$1 = var$3[var$4];
                $this.$currentEntry = var$1;
                $this.$futureEntry = var$1.$next1;
                $this.$prevEntry = null;
            }
            return $this.$currentEntry.$key;
        }
        var$1 = new ju_NoSuchElementException;
        jl_RuntimeException__init_(var$1);
        $rt_throw(var$1);
    }
    var$1 = new ju_ConcurrentModificationException;
    jl_RuntimeException__init_(var$1);
    $rt_throw(var$1);
};
function ju_AbstractList$1() {
    let a = this; jl_Object.call(a);
    a.$index = 0;
    a.$modCount1 = 0;
    a.$size1 = 0;
    a.$removeIndex = 0;
    a.$this$0 = null;
}
let ju_AbstractList$1_hasNext = $this => {
    return $this.$index < $this.$size1 ? 1 : 0;
},
ju_AbstractList$1_next = $this => {
    let var$1, var$2, var$3;
    var$1 = $this.$modCount1;
    var$2 = $this.$this$0;
    if (var$1 == var$2.$modCount) {
        var$3 = $this.$index;
        $this.$removeIndex = var$3;
        $this.$index = var$3 + 1 | 0;
        return ju_ArrayList_get(var$2, var$3);
    }
    var$2 = new ju_ConcurrentModificationException;
    jl_RuntimeException__init_(var$2);
    $rt_throw(var$2);
},
ju_NoSuchElementException = $rt_classWithoutFields(jl_RuntimeException),
ju_ConcurrentModificationException = $rt_classWithoutFields(jl_RuntimeException),
jl_Double = $rt_classWithoutFields(jl_Number),
jl_Double_TYPE = null,
jl_Double_isInfinite = $v => {
    return !(isFinite($v) ? 1 : 0) && !(isNaN($v) ? 1 : 0) ? 1 : 0;
},
jl_Double__clinit_ = () => {
    jl_Double_TYPE = $rt_cls($rt_doublecls);
},
jl_AbstractStringBuilder$Constants = $rt_classWithoutFields(),
jl_AbstractStringBuilder$Constants_doubleAnalysisResult = null,
jl_AbstractStringBuilder$Constants_floatAnalysisResult = null,
jl_AbstractStringBuilder$Constants__clinit_ = () => {
    jl_AbstractStringBuilder$Constants_doubleAnalysisResult = new otcit_DoubleAnalyzer$Result;
    jl_AbstractStringBuilder$Constants_floatAnalysisResult = new otcit_FloatAnalyzer$Result;
},
otcit_DoubleAnalyzer = $rt_classWithoutFields(),
otcit_DoubleAnalyzer_MAX_MANTISSA = 0n,
otcit_DoubleAnalyzer_resultForLog10 = null,
otcit_DoubleAnalyzer_mantissa10Table = null,
otcit_DoubleAnalyzer_exp10Table = null,
otcit_DoubleAnalyzer_analyze = ($d, $result) => {
    let $bits, $mantissa, $exponent, var$6, $posCmp, $mantissaShift, $decExponent, $binExponentCorrection, var$11, $decMantissa, $decMantissaHi, $decMantissaLow, $lowerPos, $lowerPos_0, $upperPos, $upperPos_0;
    $bits = (isNaN($d) ? 1 : 0) ? 9221120237041090560n : $rt_doubleToRawLongBits($d);
    $result.$sign = Long_asIntN(64, $bits & (-9223372036854775808n)) !== 0n ? 1 : 0;
    $mantissa = Long_asIntN(64, $bits & 4503599627370495n);
    $exponent = Long_hi($bits) >> 20 & 2047;
    if ($mantissa === 0n && !$exponent) {
        $result.$mantissa = 0n;
        $result.$exponent = 0;
        return;
    }
    if (!$exponent) {
        $mantissa = Long_asIntN(64, $mantissa << 1n);
        while (Long_asIntN(64, $mantissa & 4503599627370496n) === 0n) {
            $mantissa = Long_asIntN(64, $mantissa << 1n);
            $exponent = $exponent + (-1) | 0;
        }
    } else
        $mantissa = Long_asIntN(64, $mantissa | 4503599627370496n);
    var$6 = otcit_DoubleAnalyzer_exp10Table.data;
    $posCmp = $exponent << 16 >> 16;
    $mantissaShift = 0;
    $decExponent = var$6.length;
    if ($mantissaShift <= $decExponent) {
        $binExponentCorrection = $decExponent - 1 | 0;
        a: {
            while (true) {
                if ($mantissaShift > $binExponentCorrection) {
                    $decExponent = ( -$mantissaShift | 0) - 1 | 0;
                    break a;
                }
                $decExponent = ($mantissaShift + $binExponentCorrection | 0) / 2 | 0;
                var$11 = $rt_compare(var$6[$decExponent], $posCmp);
                if (!var$11)
                    break;
                if (var$11 > 0)
                    $binExponentCorrection = $decExponent - 1 | 0;
                else
                    $mantissaShift = $decExponent + 1 | 0;
            }
        }
        if ($decExponent < 0)
            $decExponent =  -$decExponent | 0;
        $posCmp = $decExponent + 1 | 0;
        $mantissaShift = 12 + ($exponent - var$6[$posCmp] | 0) | 0;
        $decMantissa = otcit_DoubleAnalyzer_mulAndShiftRight($mantissa, otcit_DoubleAnalyzer_mantissa10Table.data[$posCmp], $mantissaShift);
        if ($decMantissa <= otcit_DoubleAnalyzer_MAX_MANTISSA) {
            while (jl_Long_compareUnsigned($decMantissa, otcit_DoubleAnalyzer_MAX_MANTISSA) <= 0) {
                $decExponent = $decExponent + (-1) | 0;
                $decMantissa = Long_asIntN(64, Long_asIntN(64, $decMantissa * 10n) + 9n);
            }
            var$6 = otcit_DoubleAnalyzer_exp10Table.data;
            $posCmp = $decExponent + 1 | 0;
            $mantissaShift = 12 + ($exponent - var$6[$posCmp] | 0) | 0;
            $decMantissa = otcit_DoubleAnalyzer_mulAndShiftRight($mantissa, otcit_DoubleAnalyzer_mantissa10Table.data[$posCmp], $mantissaShift);
        }
        $mantissa = Long_asIntN(64, $mantissa << 1n);
        $bits = Long_asIntN(64, $mantissa + 1n);
        var$6 = otcit_DoubleAnalyzer_mantissa10Table.data;
        $posCmp = $decExponent + 1 | 0;
        $decMantissaHi = var$6[$posCmp];
        $exponent = $mantissaShift - 1 | 0;
        $decMantissaHi = otcit_DoubleAnalyzer_mulAndShiftRight($bits, $decMantissaHi, $exponent);
        $decMantissaLow = otcit_DoubleAnalyzer_mulAndShiftRight(Long_asIntN(64, $mantissa - 1n), otcit_DoubleAnalyzer_mantissa10Table.data[$posCmp], $exponent);
        $lowerPos = 1n;
        while (true) {
            $lowerPos_0 = Long_asIntN(64, $lowerPos * 10n);
            if (jl_Long_compareUnsigned(jl_Long_divideUnsigned($decMantissa, $lowerPos_0), jl_Long_divideUnsigned($decMantissaLow, $lowerPos_0)) <= 0)
                break;
            $lowerPos = $lowerPos_0;
        }
        $upperPos = 1n;
        while (true) {
            $upperPos_0 = Long_asIntN(64, $upperPos * 10n);
            if (jl_Long_compareUnsigned(jl_Long_divideUnsigned($decMantissa, $upperPos_0), jl_Long_divideUnsigned($decMantissaHi, $upperPos_0)) >= 0)
                break;
            $upperPos = $upperPos_0;
        }
        $posCmp = jl_Long_compareUnsigned($lowerPos, $upperPos);
        $mantissa = $posCmp <= 0 ? ($posCmp >= 0 ? Long_asIntN(64, jl_Long_divideUnsigned(Long_asIntN(64, $decMantissa + Long_asIntN(64, $upperPos / 2n)), $upperPos) * $upperPos) : Long_asIntN(64, Long_asIntN(64, jl_Long_divideUnsigned($decMantissa, $upperPos) * $upperPos) + $upperPos)) : Long_asIntN(64, jl_Long_divideUnsigned($decMantissa, $lowerPos) * $lowerPos);
        if (jl_Long_compareUnsigned($mantissa, 1000000000000000000n) >= 0)
            while (true) {
                $decExponent = $decExponent + 1 | 0;
                $mantissa = jl_Long_divideUnsigned($mantissa, 10n);
                if (jl_Long_compareUnsigned($mantissa, 1000000000000000000n) < 0)
                    break;
            }
        else if (jl_Long_compareUnsigned($mantissa, 100000000000000000n) < 0) {
            $decExponent = $decExponent + (-1) | 0;
            $mantissa = Long_asIntN(64, $mantissa * 10n);
        }
        $result.$mantissa = $mantissa;
        $result.$exponent = $decExponent - 330 | 0;
        return;
    }
    $result = new jl_IllegalArgumentException;
    jl_RuntimeException__init_($result);
    $rt_throw($result);
},
otcit_DoubleAnalyzer_mulAndShiftRight = ($a, $b, $shift) => {
    let $a0, $a1, $b0, $b1, $p00, $p01, $p10, $p11, $mid, $hi;
    $a0 = Long_asIntN(64, $a & 4294967295n);
    $a1 = Long_asIntN(64, Long_asUintN(64, $a) >> 32n);
    $b0 = Long_asIntN(64, $b & 4294967295n);
    $b1 = Long_asIntN(64, Long_asUintN(64, $b) >> 32n);
    $p00 = Long_asIntN(64, $a0 * $b0);
    $p01 = Long_asIntN(64, $a0 * $b1);
    $p10 = Long_asIntN(64, $a1 * $b0);
    $p11 = Long_asIntN(64, $a1 * $b1);
    $mid = Long_asIntN(64, Long_asIntN(64, Long_asIntN(64, Long_asUintN(64, $p00) >> 32n) + Long_asIntN(64, $p01 & 4294967295n)) + Long_asIntN(64, $p10 & 4294967295n));
    $hi = Long_asIntN(64, Long_asIntN(64, Long_asIntN(64, $p11 + Long_asIntN(64, Long_asUintN(64, $p01) >> 32n)) + Long_asIntN(64, Long_asUintN(64, $p10) >> 32n)) + Long_asIntN(64, Long_asUintN(64, $mid) >> 32n));
    if ($shift)
        return Long_asIntN(64, Long_shl($hi, $shift) | Long_shru(Long_asIntN(64, Long_asIntN(64, $mid << 32n) | Long_asIntN(64, $p00 & 4294967295n)), 64 - $shift | 0));
    return $hi;
},
otcit_DoubleAnalyzer__clinit_ = () => {
    otcit_DoubleAnalyzer_MAX_MANTISSA = jl_Long_divideUnsigned((-1n), 10n);
    otcit_DoubleAnalyzer_resultForLog10 = otcit_DoubleAnalyzer$Result__init_();
    otcit_DoubleAnalyzer_mantissa10Table = $rt_createLongArrayFromData([(-9023189732560287392n), (-3369057127870728857n), (-6384594517038493409n), (-8797024428372705051n), (-3007192641170597111n), (-6095102927678388012n), (-8565431156884620733n), (-2636643406789662203n), (-5798663540173640086n), (-8328279646880822392n), (-2257200990783584857n), (-5495109607368778209n), (-8085436500636932890n), (-1868651956793361655n), (-5184270380176599647n), (-7836765118883190041n), (-1470777745987373096n), (-4865971011531808800n),
    (-7582125623967357363n), (-1063354554122040811n), (-4540032458039542972n), (-7321374781173544701n), (-646153205651940552n), (-4206271379263462765n), (-7054365918152680535n), (-218939024818557886n), (-3864500034596756632n), (-6780948842419315629n), (-9114107888677362827n), (-3514526177658049553n), (-6500969756868349965n), (-8890124620236590296n), (-3156152948152813503n), (-6214271173264161126n), (-8660765753353239224n), (-2789178761139451788n), (-5920691823653471754n), (-8425902273664687727n), (-2413397193637769393n),
    (-5620066569652125837n), (-8185402070463610993n), (-2028596868516046619n), (-5312226309554747619n), (-7939129862385708418n), (-1634561335591402499n), (-4996997883215032323n), (-7686947121313936181n), (-1231068949876566920n), (-4674203974643163860n), (-7428711994456441411n), (-817892746904575288n), (-4343663012265570553n), (-7164279224554366766n), (-394800315061255856n), (-4005189066790915008n), (-6893500068174642330n), (-9204148869281624187n), (-3658591746624867729n), (-6616222212041804507n), (-8982326584375353929n),
    (-3303676090774835316n), (-6332289687361778576n), (-8755180564631333184n), (-2940242459184402125n), (-6041542782089432023n), (-8522583040413455942n), (-2568086420435798537n), (-5743817951090549153n), (-8284403175614349646n), (-2186998636757228463n), (-5438947724147693094n), (-8040506994060064798n), (-1796764746270372707n), (-5126760611758208489n), (-7790757304148477115n), (-1397165242411832414n), (-4807081008671376254n), (-7535013621679011327n), (-987975350460687153n), (-4479729095110460046n), (-7273132090830278360n),
    (-568964901102714406n), (-4144520735624081848n), (-7004965403241175802n), (-139898200960150313n), (-3801267375510030573n), (-6730362715149934782n), (-9073638986861858149n), (-3449775934753242068n), (-6449169562544503978n), (-8848684464777513506n), (-3089848699418290639n), (-6161227774276542835n), (-8618331034163144591n), (-2721283210435300376n), (-5866375383090150624n), (-8382449121214030822n), (-2343872149716718346n), (-5564446534515285000n), (-8140906042354138323n), (-1957403223540890347n), (-5255271393574622601n),
    (-7893565929601608404n), (-1561659043136842477n), (-4938676049251384305n), (-7640289654143017767n), (-1156417002403097458n), (-4614482416664388289n), (-7380934748073420955n), (-741449152691742558n), (-4282508136895304370n), (-7115355324258153819n), (-316522074587315140n), (-3942566474411762436n), (-6843401994271320272n), (-9164070410158966541n), (-3594466212028615495n), (-6564921784364802720n), (-8941286242233752499n), (-3238011543348273028n), (-6279758049420528746n), (-8713155254278333320n), (-2873001962619602342n),
    (-5987750384837592197n), (-8479549122611984081n), (-2499232151953443560n), (-5688734536304665171n), (-8240336443785642460n), (-2116491865831296966n), (-5382542307406947896n), (-7995382660667468640n), (-1724565812842218855n), (-5069001465015685407n), (-7744549986754458649n), (-1323233534581402868n), (-4747935642407032618n), (-7487697328667536418n), (-912269281642327298n), (-4419164240055772162n), (-7224680206786528053n), (-491441886632713915n), (-4082502324048081455n), (-6955350673980375487n), (-60514634142869810n),
    (-3737760522056206171n), (-6679557232386875260n), (-9032994600651410532n), (-3384744916816525881n), (-6397144748195131028n), (-8807064613298015146n), (-3023256937051093263n), (-6107954364382784934n), (-8575712306248138270n), (-2653093245771290262n), (-5811823411358942533n), (-8338807543829064350n), (-2274045625900771990n), (-5508585315462527915n), (-8096217067111932656n), (-1885900863153361279n), (-5198069505264599346n), (-7847804418953589800n), (-1488440626100012711n), (-4880101315621920492n), (-7593429867239446717n),
    (-1081441343357383777n), (-4554501889427817345n), (-7332950326284164199n), (-664674077828931749n), (-4221088077005055722n), (-7066219276345954901n), (-237904397927796872n), (-3879672333084147821n), (-6793086681209228580n), (-9123818159709293187n), (-3530062611309138130n), (-6513398903789220827n), (-8900067937773286985n), (-3172062256211528206n), (-6226998619711132888n), (-8670947710510816634n), (-2805469892591575644n), (-5933724728815170839n), (-8436328597794046994n), (-2430079312244744221n), (-5633412264537705700n),
    (-8196078626372074883n), (-2045679357969588844n), (-5325892301117581398n), (-7950062655635975442n), (-1652053804791829737n), (-5010991858575374113n), (-7698142301602209614n), (-1248981238337804412n), (-4688533805412153853n), (-7440175859071633406n), (-836234930288882479n), (-4358336758973016307n), (-7176018221920323369n), (-413582710846786420n), (-4020214983419339459n), (-6905520801477381891n), (-9213765455923815836n), (-3673978285252374367n), (-6628531442943809817n), (-8992173969096958177n), (-3319431906329402113n),
    (-6344894339805432014n), (-8765264286586255934n), (-2956376414312278525n), (-6054449946191733143n), (-8532908771695296838n), (-2584607590486743971n), (-5757034887131305500n), (-8294976724446954723n), (-2203916314889396588n), (-5452481866653427593n), (-8051334308064652398n), (-1814088448677712867n), (-5140619573684080617n), (-7801844473689174817n), (-1414904713676948737n), (-4821272585683469313n), (-7546366883288685774n), (-1006140569036166268n), (-4494261269970843337n), (-7284757830718584993n), (-587566084924005019n),
    (-4159401682681114339n), (-7016870160886801794n), (-158945813193151901n), (-3816505465296431844n), (-6742553186979055799n), (-9083391364325154962n), (-3465379738694516970n), (-6461652605697523899n), (-8858670899299929442n), (-3105826994654156138n), (-6174010410465235234n), (-8628557143114098510n), (-2737644984756826647n), (-5879464802547371641n), (-8392920656779807636n), (-2360626606621961247n), (-5577850100039479321n), (-8151628894773493780n), (-1974559787411859078n), (-5268996644671397586n), (-7904546130479028392n),
    (-1579227364540714458n), (-4952730706374481889n), (-7651533379841495835n), (-1174406963520662366n), (-4628874385558440216n), (-7392448323188662496n), (-759870872876129024n), (-4297245513042813542n), (-7127145225176161157n), (-335385916056126881n), (-3957657547586811828n), (-6855474852811359786n), (-9173728696990998152n), (-3609919470959866074n), (-6577284391509803182n), (-8951176327949752869n), (-3253835680493873621n), (-6292417359137009220n), (-8723282702051517699n), (-2889205879056697349n), (-6000713517987268202n),
    (-8489919629131724885n), (-2515824962385028846n), (-5702008784649933400n), (-8250955842461857044n), (-2133482903713240300n), (-5396135137712502563n), (-8006256924911912374n), (-1741964635633328828n), (-5082920523248573386n), (-7755685233340769032n), (-1341049929119499481n), (-4762188758037509908n), (-7499099821171918250n), (-930513269649338230n), (-4433759430461380907n), (-7236356359111015049n), (-510123730351893109n), (-4097447799023424810n), (-6967307053960650171n), (-79644842111309304n), (-3753064688430957767n),
    (-6691800565486676537n), (-9042789267131251553n), (-3400416383184271515n), (-6409681921289327535n), (-8817094351773372351n), (-3039304518611664792n), (-6120792429631242157n), (-8585982758446904049n), (-2669525969289315508n), (-5824969590173362730n), (-8349324486880600507n), (-2290872734783229842n), (-5522047002568494197n), (-8106986416796705681n), (-1903131822648998119n), (-5211854272861108819n), (-7858832233030797378n), (-1506085128623544835n), (-4894216917640746191n), (-7604722348854507276n), (-1099509313941480672n),
    (-4568956265895094861n), (-7344513827457986212n), (-683175679707046970n), (-4235889358507547899n), (-7078060301547948643n), (-256850038250986858n), (-3894828845342699810n), (-6805211891016070171n), (-9133518327554766460n), (-3545582879861895366n), (-6525815118631426616n), (-8910000909647051616n), (-3187955011209551616n), (-6239712823709551616n), (-8681119073709551616n), (-2821744073709551616n), (-5946744073709551616n), (-8446744073709551616n), (-2446744073709551616n), (-5646744073709551616n), (-8206744073709551616n),
    (-2062744073709551616n), (-5339544073709551616n), (-7960984073709551616n), (-1669528073709551616n), (-5024971273709551616n), (-7709325833709551616n), (-1266874889709551616n), (-4702848726509551616n), (-7451627795949551616n), (-854558029293551616n), (-4372995238176751616n), (-7187745005283311616n), (-432345564227567616n), (-4035225266123964416n), (-6917529027641081856n), (-9223372036854775808n), (-3689348814741910324n), (-6640827866535438582n), (-9002011107970261189n), (-3335171328526686933n), (-6357485877563259869n),
    (-8775337516792518219n), (-2972493582642298180n), (-6067343680855748868n), (-8543223759426509417n), (-2601111570856684098n), (-5770238071427257602n), (-8305539271883716405n), (-2220816390788215277n), (-5466001927372482545n), (-8062150356639896359n), (-1831394126398103205n), (-5154464115860392887n), (-7812920107430224633n), (-1432625727662628443n), (-4835449396872013078n), (-7557708332239520786n), (-1024286887357502287n), (-4508778324627912153n), (-7296371474444240046n), (-606147914885053103n), (-4174267146649952806n),
    (-7028762532061872568n), (-177973607073265139n), (-3831727700400522434n), (-6754730975062328271n), (-9093133594791772940n), (-3480967307441105734n), (-6474122660694794911n), (-8868646943297746252n), (-3121788665050663033n), (-6186779746782440750n), (-8638772612167862923n), (-2753989735242849707n), (-5892540602936190089n), (-8403381297090862394n), (-2377363631119648861n), (-5591239719637629412n), (-8162340590452013853n), (-1991698500497491195n), (-5282707615139903279n), (-7915514906853832947n), (-1596777406740401745n),
    (-4966770740134231719n), (-7662765406849295699n), (-1192378206733142148n), (-4643251380128424042n), (-7403949918844649557n), (-778273425925708321n), (-4311967555482476980n), (-7138922859127891907n), (-354230130378896082n), (-3972732919045027189n), (-6867535149977932074n), (-9183376934724255983n), (-3625356651333078602n), (-6589634135808373205n), (-8961056123388608887n), (-3269643353196043250n), (-6305063497298744923n), (-8733399612580906262n), (-2905392935903719049n), (-6013663163464885563n), (-8500279345513818773n),
    (-2532400508596379068n), (-5715269221619013577n), (-8261564192037121185n), (-2150456263033662926n), (-5409713825168840664n), (-8017119874876982855n), (-1759345355577441598n), (-5096825099203863602n), (-7766808894105001205n), (-1358847786342270957n), (-4776427043815727089n), (-7510490449794491995n), (-948738275445456222n), (-4448339435098275301n), (-7248020362820530564n), (-528786136287117932n), (-4112377723771604669n), (-6979250993759194058n), (-98755145788979524n), (-3768352931373093942n), (-6704031159840385477n),
    (-9052573742614218705n), (-3416071543957018958n), (-6422206049907525490n), (-8827113654667930715n), (-3055335403242958174n), (-6133617137336276863n), (-8596242524610931813n), (-2685941595151759932n), (-5838102090863318269n), (-8359830487432564938n), (-2307682335666372931n), (-5535494683275008668n), (-8117744561361917258n), (-1920344853953336643n), (-5225624697904579637n), (-7869848573065574033n), (-1523711272679187483n), (-4908317832885260310n), (-7616003081050118571n), (-1117558485454458744n), (-4583395603105477319n),
    (-7356065297226292178n), (-701658031336336515n), (-4250675239810979535n), (-7089889006590693952n), (-275775966319379353n), (-3909969587797413806n), (-6817324484979841368n), (-9143208402725783417n), (-3561087000135522498n), (-6538218414850328322n), (-8919923546622172981n), (-3203831230369745799n), (-6252413799037706963n), (-8691279853972075893n), (-2838001322129590460n), (-5959749872445582691n), (-8457148712698376476n), (-2463391496091671392n), (-5660062011615247437n), (-8217398424034108273n), (-2079791034228842266n),
    (-5353181642124984136n), (-7971894128441897632n), (-1686984161281305242n), (-5038936143766954517n), (-7720497729755473937n), (-1284749923383027329n), (-4717148753448332187n), (-7463067817500576073n), (-872862063775190746n), (-4387638465762062920n), (-7199459587351560659n), (-451088895536766085n), (-4050219931171323192n), (-6929524759678968877n), (-19193171260619233n), (-3704703351750405709n), (-6653111496142234891n), (-9011838011655698236n), (-3350894374423386208n), (-6370064314280619289n), (-8785400266166405755n),
    (-2988593981640518238n), (-6080224000054324913n), (-8553528014785370254n), (-2617598379430861437n), (-5783427518286599473n), (-8316090829371189901n), (-2237698882768172872n), (-5479507920956448621n), (-8072955151507069220n), (-1848681798185579782n), (-5168294253290374149n), (-7823984217374209643n), (-1450328303573004458n), (-4849611457600313890n), (-7569037980822161435n), (-1042414325089727327n), (-4523280274813692185n), (-7307973034592864071n), (-624710411122851544n), (-4189117143640191558n), (-7040642529654063570n),
    (-196981603220770742n), (-3846934097318526917n), (-6766896092596731857n), (-9102865688819295809n), (-3496538657885142324n), (-6486579741050024183n), (-8878612607581929669n), (-3137733727905356501n), (-6199535797066195524n), (-8648977452394866743n), (-2770317479606055818n), (-5905602798426754978n), (-8413831053483314306n), (-2394083241347571919n), (-5604615407819967859n), (-8173041140997884610n), (-2008819381370884406n), (-5296404319838617848n), (-7926472270612804602n), (-1614309188754756393n), (-4980796165745715438n),
    (-7673985747338482674n), (-1210330751515841308n), (-4657613415954583370n), (-7415439547505577019n), (-796656831783192261n), (-4326674280168464132n), (-7150688238876681629n), (-373054737976959636n), (-3987792605123478032n), (-6879582898840692749n), (-9193015133814464522n), (-3640777769877412266n), (-6601971030643840136n), (-8970925639256982432n), (-3285434578585440922n), (-6317696477610263061n), (-8743505996830120772n), (-2921563150702462265n), (-6026599335303880135n), (-8510628282985014432n), (-2548958808550292121n),
    (-5728515861582144020n), (-8272161504007625539n), (-2167411962186469893n), (-5423278384491086237n), (-8027971522334779313n), (-1776707991509915931n), (-5110715207949843068n), (-7777920981101784778n), (-1376627125537124675n), (-4790650515171610063n), (-7521869226879198374n), (-966944318780986428n), (-4462904269766699466n), (-7259672230555269896n), (-547429124662700864n), (-4127292114472071014n), (-6991182506319567135n), (-117845565885576446n), (-3783625267450371480n), (-6716249028702207507n), (-9062348037703676329n),
    (-3431710416100151157n), (-6434717147622031249n), (-8837122532839535322n), (-3071349608317525546n), (-6146428501395930760n), (-8606491615858654931n), (-2702340141148116920n), (-5851220927660403859n), (-8370325556870233411n), (-2324474446766642487n), (-5548928372155224313n), (-8128491512466089774n), (-1937539975720012668n), (-5239380795317920458n), (-7880853450996246689n), (-1541319077368263733n), (-4922404076636521310n), (-7627272076051127371n), (-1135588877456072824n), (-4597819916706768583n), (-7367604748107325189n),
    (-720121152745989333n), (-4265445736938701790n), (-7101705404292871755n), (-294682202642863838n), (-3925094576856201394n), (-6829424476226871438n), (-9152888395723407474n), (-3576574988931720989n), (-6550608805887287114n), (-8929835859451740015n), (-3219690930897053053n), (-6265101559459552766n), (-8701430062309552536n), (-2854241655469553088n), (-5972742139117552794n), (-8467542526035952558n), (-2480021597431793123n), (-5673366092687344822n), (-8228041688891786181n), (-2096820258001126919n), (-5366805021142811859n),
    (-7982792831656159810n), (-1704422086424124727n), (-5052886483881210105n), (-7731658001846878407n), (-1302606358729274481n), (-4731433901725329908n), (-7474495936122174250n), (-891147053569747830n), (-4402266457597708587n), (-7211161980820077193n), (-469812725086392539n), (-4065198994811024355n), (-6941508010590729807n), (-38366372719436721n), (-3720041912917459700n), (-6665382345075878084n), (-9021654690802612790n), (-3366601061058449494n), (-6382629663588669919n), (-8795452545612846258n), (-3004677628754823043n),
    (-6093090917745768758n), (-8563821548938525330n), (-2634068034075909558n), (-5796603242002637969n), (-8326631408344020699n), (-2254563809124702148n), (-5492999862041672042n), (-8083748704375247957n), (-1865951482774665761n), (-5182110000961642932n), (-7835036815511224672n), (-1468012460592228864n)]);
    otcit_DoubleAnalyzer_exp10Table = $rt_createShortArrayFromData([(-70), (-66), (-63), (-60), (-56), (-53), (-50), (-46), (-43), (-40), (-36), (-33), (-30), (-26), (-23), (-20), (-16), (-13), (-10), (-6), (-3), 0, 4, 7, 10, 14, 17, 20, 23, 27, 30, 33, 37, 40, 43, 47, 50, 53, 57, 60, 63, 67, 70, 73, 77, 80, 83, 87, 90, 93, 97, 100, 103, 107, 110, 113, 116, 120, 123, 126, 130, 133, 136, 140, 143, 146, 150, 153, 156, 160, 163, 166, 170, 173, 176, 180, 183, 186, 190, 193, 196, 200, 203, 206, 210, 213, 216, 219,
    223, 226, 229, 233, 236, 239, 243, 246, 249, 253, 256, 259, 263, 266, 269, 273, 276, 279, 283, 286, 289, 293, 296, 299, 303, 306, 309, 312, 316, 319, 322, 326, 329, 332, 336, 339, 342, 346, 349, 352, 356, 359, 362, 366, 369, 372, 376, 379, 382, 386, 389, 392, 396, 399, 402, 406, 409, 412, 415, 419, 422, 425, 429, 432, 435, 439, 442, 445, 449, 452, 455, 459, 462, 465, 469, 472, 475, 479, 482, 485, 489, 492, 495, 499, 502, 505, 508, 512, 515, 518, 522, 525, 528, 532, 535, 538, 542, 545, 548, 552, 555, 558,
    562, 565, 568, 572, 575, 578, 582, 585, 588, 592, 595, 598, 601, 605, 608, 611, 615, 618, 621, 625, 628, 631, 635, 638, 641, 645, 648, 651, 655, 658, 661, 665, 668, 671, 675, 678, 681, 685, 688, 691, 695, 698, 701, 704, 708, 711, 714, 718, 721, 724, 728, 731, 734, 738, 741, 744, 748, 751, 754, 758, 761, 764, 768, 771, 774, 778, 781, 784, 788, 791, 794, 797, 801, 804, 807, 811, 814, 817, 821, 824, 827, 831, 834, 837, 841, 844, 847, 851, 854, 857, 861, 864, 867, 871, 874, 877, 881, 884, 887, 891, 894, 897,
    900, 904, 907, 910, 914, 917, 920, 924, 927, 930, 934, 937, 940, 944, 947, 950, 954, 957, 960, 964, 967, 970, 974, 977, 980, 984, 987, 990, 993, 997, 1000, 1003, 1007, 1010, 1013, 1017, 1020, 1023, 1027, 1030, 1033, 1037, 1040, 1043, 1047, 1050, 1053, 1057, 1060, 1063, 1067, 1070, 1073, 1077, 1080, 1083, 1086, 1090, 1093, 1096, 1100, 1103, 1106, 1110, 1113, 1116, 1120, 1123, 1126, 1130, 1133, 1136, 1140, 1143, 1146, 1150, 1153, 1156, 1160, 1163, 1166, 1170, 1173, 1176, 1180, 1183, 1186, 1189, 1193, 1196,
    1199, 1203, 1206, 1209, 1213, 1216, 1219, 1223, 1226, 1229, 1233, 1236, 1239, 1243, 1246, 1249, 1253, 1256, 1259, 1263, 1266, 1269, 1273, 1276, 1279, 1282, 1286, 1289, 1292, 1296, 1299, 1302, 1306, 1309, 1312, 1316, 1319, 1322, 1326, 1329, 1332, 1336, 1339, 1342, 1346, 1349, 1352, 1356, 1359, 1362, 1366, 1369, 1372, 1376, 1379, 1382, 1385, 1389, 1392, 1395, 1399, 1402, 1405, 1409, 1412, 1415, 1419, 1422, 1425, 1429, 1432, 1435, 1439, 1442, 1445, 1449, 1452, 1455, 1459, 1462, 1465, 1469, 1472, 1475, 1478,
    1482, 1485, 1488, 1492, 1495, 1498, 1502, 1505, 1508, 1512, 1515, 1518, 1522, 1525, 1528, 1532, 1535, 1538, 1542, 1545, 1548, 1552, 1555, 1558, 1562, 1565, 1568, 1572, 1575, 1578, 1581, 1585, 1588, 1591, 1595, 1598, 1601, 1605, 1608, 1611, 1615, 1618, 1621, 1625, 1628, 1631, 1635, 1638, 1641, 1645, 1648, 1651, 1655, 1658, 1661, 1665, 1668, 1671, 1674, 1678, 1681, 1684, 1688, 1691, 1694, 1698, 1701, 1704, 1708, 1711, 1714, 1718, 1721, 1724, 1728, 1731, 1734, 1738, 1741, 1744, 1748, 1751, 1754, 1758, 1761,
    1764, 1767, 1771, 1774, 1777, 1781, 1784, 1787, 1791, 1794, 1797, 1801, 1804, 1807, 1811, 1814, 1817, 1821, 1824, 1827, 1831, 1834, 1837, 1841, 1844, 1847, 1851, 1854, 1857, 1861, 1864, 1867, 1870, 1874, 1877, 1880, 1884, 1887, 1890, 1894, 1897, 1900, 1904, 1907, 1910, 1914, 1917, 1920, 1924, 1927, 1930, 1934, 1937, 1940, 1944, 1947, 1950, 1954, 1957, 1960, 1963, 1967, 1970, 1973, 1977, 1980, 1983, 1987, 1990, 1993, 1997, 2000, 2003, 2007, 2010, 2013, 2017, 2020, 2023, 2027, 2030, 2033, 2037, 2040, 2043,
    2047, 2050, 2053, 2057, 2060, 2063, 2066, 2070, 2073, 2076, 2080, 2083, 2086, 2090, 2093, 2096, 2100, 2103, 2106, 2110, 2113, 2116, 2120]);
};
function otcit_DoubleAnalyzer$Result() {
    let a = this; jl_Object.call(a);
    a.$mantissa = 0n;
    a.$exponent = 0;
    a.$sign = 0;
}
let otcit_DoubleAnalyzer$Result__init_0 = $this => {
    return;
},
otcit_DoubleAnalyzer$Result__init_ = () => {
    let var_0 = new otcit_DoubleAnalyzer$Result();
    otcit_DoubleAnalyzer$Result__init_0(var_0);
    return var_0;
},
jl_Long = $rt_classWithoutFields(jl_Number),
jl_Long_TYPE = null,
jl_Long_divideUnsigned = (var$1, var$2) => {
    return Long_asIntN(64, Long_asUintN(64, var$1) / Long_asUintN(64, var$2));
},
jl_Long_compareUnsigned = (var$1, var$2) => {
    return Long_ucompare(var$1, var$2);
},
jl_Long__clinit_ = () => {
    jl_Long_TYPE = $rt_cls($rt_longcls);
},
otcit_FloatAnalyzer$Result = $rt_classWithoutFields();
$rt_packages([-1, "java", 0, "util", 1, "regex", 0, "lang", -1, "org", 4, "teavm", 5, "classlib", 6, "impl", 7, "unicode"
]);
$rt_metadata([jl_Object, "Object", 3, 0, [], 1, 0, 0, ["$toString", $rt_wrapFunction0(jl_Object_toString)],
ji_Serializable, 0, jl_Object, [], 1537, 0, 0, 0,
jl_Comparable, 0, jl_Object, [], 1537, 0, 0, 0,
jl_CharSequence, 0, jl_Object, [], 1537, 0, 0, 0,
jl_String, "String", 3, jl_Object, [ji_Serializable, jl_Comparable, jl_CharSequence], 17, 0, 0, ["$toString", $rt_wrapFunction0(jl_String_toString), "$equals", $rt_wrapFunction1(jl_String_equals), "$hashCode", $rt_wrapFunction0(jl_String_hashCode)],
jlr_AnnotatedElement, 0, jl_Object, [], 1537, 0, 0, 0,
jlr_GenericDeclaration, 0, jl_Object, [jlr_AnnotatedElement], 1537, 0, 0, 0,
jlr_Type, 0, jl_Object, [], 1537, 0, 0, 0,
jl_Class, 0, jl_Object, [jlr_GenericDeclaration, jlr_Type], 17, 0, 0, 0,
jl_Number, 0, jl_Object, [ji_Serializable], 1025, 0, 0, 0,
jl_Integer, "Integer", 3, jl_Number, [jl_Comparable], 1, 0, 0, ["$toString", $rt_wrapFunction0(jl_Integer_toString0)],
jl_AbstractStringBuilder, 0, jl_Object, [ji_Serializable, jl_CharSequence], 0, 0, 0, ["$ensureCapacity", $rt_wrapFunction1(jl_AbstractStringBuilder_ensureCapacity), "$toString", $rt_wrapFunction0(jl_AbstractStringBuilder_toString)],
jl_Appendable, 0, jl_Object, [], 1537, 0, 0, 0,
jl_StringBuilder, 0, jl_AbstractStringBuilder, [jl_Appendable], 1, 0, 0, ["$toString", $rt_wrapFunction0(jl_StringBuilder_toString), "$ensureCapacity", $rt_wrapFunction1(jl_StringBuilder_ensureCapacity), "$insert", $rt_wrapFunction2(jl_StringBuilder_insert0), "$insert2", $rt_wrapFunction2(jl_StringBuilder_insert), "$insert0", $rt_wrapFunction2(jl_StringBuilder_insert1)],
jl_Throwable, 0, jl_Object, [], 1, 0, 0, 0,
jl_Exception, 0, jl_Throwable, [], 1, 0, 0, 0,
jl_RuntimeException, 0, jl_Exception, [], 1, 0, 0, 0,
otrr_ReflectionInfo, 0, jl_Object, [], 1025, 0, 0, 0,
otrr_ClassInfo, 0, otrr_ReflectionInfo, [], 17, 0, 0, 0,
otr_StringInfo, 0, otrr_ReflectionInfo, [], 17, 0, 0, 0,
csm_NdSolve, 0, jl_Object, [], 1, 0, () => csm_NdSolve_$callClinit(), 0,
jl_ClassCastException, "ClassCastException", 3, jl_RuntimeException, [], 1, 0, 0, 0,
otp_Platform, 0, jl_Object, [], 17, 0, 0, 0,
otji_JS, 0, jl_Object, [], 17, 0, 0, 0,
otci_IntegerUtil, 0, jl_Object, [], 17, 0, 0, 0,
ju_Comparator, 0, jl_Object, [], 1537, 0, 0, 0,
jl_String$_clinit_$lambda$_123_0, 0, jl_Object, [ju_Comparator], 1, 0, 0, 0,
jl_Character, "Character", 3, jl_Object, [jl_Comparable], 1, 0, 0, ["$toString", $rt_wrapFunction0(jl_Character_toString), "$equals", $rt_wrapFunction1(jl_Character_equals), "$hashCode", $rt_wrapFunction0(jl_Character_hashCode)],
ju_Objects, 0, jl_Object, [], 17, 0, 0, 0,
otji_JSWrapper, 0, jl_Object, [], 17, 0, 0, 0,
csm_NdSolve$PuzzleIO, 0, jl_Object, [], 0, 0, 0, 0,
jur_Pattern, 0, jl_Object, [ji_Serializable], 17, 0, 0, 0,
jl_IndexOutOfBoundsException, "IndexOutOfBoundsException", 3, jl_RuntimeException, [], 1, 0, 0, 0,
jur_MatchResult, 0, jl_Object, [], 1537, 0, 0, 0,
jur_Matcher, 0, jl_Object, [jur_MatchResult], 17, 0, 0, 0,
ju_Map, 0, jl_Object, [], 1537, 0, 0, 0,
ju_AbstractMap, 0, jl_Object, [ju_Map], 1025, 0, 0, 0,
jl_Cloneable, 0, jl_Object, [], 1537, 0, 0, 0,
ju_HashMap, 0, ju_AbstractMap, [jl_Cloneable, ji_Serializable], 1, 0, 0, 0,
jl_System, 0, jl_Object, [], 17, 0, 0, 0,
jl_Error, "Error", 3, jl_Throwable, [], 1, 0, 0, 0,
jl_Math, 0, jl_Object, [], 17, 0, 0, 0,
csm_Arrays, 0, jl_Object, [], 0, 0, 0, 0,
csm_NdSolve$PuzzleManipulation, 0, jl_Object, [], 0, 0, 0, 0,
jl_VirtualMachineError, 0, jl_Error, [], 1, 0, 0, 0,
jl_OutOfMemoryError, 0, jl_VirtualMachineError, [], 1, 0, 0, 0,
csm_NdSolve$SolveStuff, 0, jl_Object, [], 0, 0, 0, 0,
jl_StringIndexOutOfBoundsException, "StringIndexOutOfBoundsException", 3, jl_IndexOutOfBoundsException, [], 1, 0, 0, 0,
jl_StringBuffer, 0, jl_AbstractStringBuilder, [jl_Appendable], 1, 0, 0, ["$ensureCapacity", $rt_wrapFunction1(jl_StringBuffer_ensureCapacity), "$insert", $rt_wrapFunction2(jl_StringBuffer_insert1), "$insert2", $rt_wrapFunction2(jl_StringBuffer_insert0), "$insert0", $rt_wrapFunction2(jl_StringBuffer_insert)],
jl_AutoCloseable, 0, jl_Object, [], 1537, 0, 0, 0]);
$rt_metadata([ji_Closeable, 0, jl_Object, [jl_AutoCloseable], 1537, 0, 0, 0,
ji_Flushable, 0, jl_Object, [], 1537, 0, 0, 0,
ji_OutputStream, 0, jl_Object, [ji_Closeable, ji_Flushable], 1025, 0, 0, 0,
ji_FilterOutputStream, 0, ji_OutputStream, [], 1, 0, 0, 0,
ji_PrintStream, 0, ji_FilterOutputStream, [jl_Appendable], 1, 0, 0, 0,
otcic_JsConsolePrintStream, 0, ji_PrintStream, [], 1025, 0, 0, 0,
otcic_JSStdoutPrintStream, 0, otcic_JsConsolePrintStream, [], 1, 0, 0, ["$print", $rt_wrapFunction1(otcic_JSStdoutPrintStream_print)],
jur_PatternFactory, 0, jl_Object, [], 16, 0, 0, 0,
jl_Iterable, 0, jl_Object, [], 1537, 0, 0, 0,
ju_Collection, 0, jl_Object, [jl_Iterable], 1537, 0, 0, 0,
ju_AbstractCollection, 0, jl_Object, [ju_Collection], 1025, 0, 0, 0,
ju_SequencedCollection, 0, jl_Object, [ju_Collection], 1537, 0, 0, 0,
ju_List, 0, jl_Object, [ju_SequencedCollection], 1537, 0, 0, 0,
ju_AbstractList, 0, ju_AbstractCollection, [ju_List], 1025, 0, 0, 0,
ju_RandomAccess, 0, jl_Object, [], 1537, 0, 0, 0,
ju_ArrayList, "ArrayList", 1, ju_AbstractList, [jl_Cloneable, ji_Serializable, ju_RandomAccess], 1, 0, 0, ["$toString", $rt_wrapFunction0(ju_ArrayList_toString)],
csm_NdSolve$Utils, 0, jl_Object, [], 0, 0, 0, 0,
ji_Writer, 0, jl_Object, [jl_Appendable, ji_Closeable, ji_Flushable], 1025, 0, 0, 0,
ji_PrintWriter, 0, ji_Writer, [], 1, 0, 0, 0,
otcic_JSStderrPrintStream, 0, otcic_JsConsolePrintStream, [], 1, 0, 0, ["$print", $rt_wrapFunction1(otcic_JSStderrPrintStream_print)],
jur_MatchResultImpl, 0, jl_Object, [jur_MatchResult], 0, 0, 0, 0,
jlr_Array, 0, jl_Object, [], 17, 0, 0, 0,
jur_AbstractSet, 0, jl_Object, [], 1024, 0, 0, 0,
jur_StateMachineSet, 0, jur_AbstractSet, [], 0, 0, 0, ["$matches", $rt_wrapFunction3(jur_StateMachineSet_matches)],
jur_FSet, 0, jur_AbstractSet, [], 0, 0, () => jur_FSet_$callClinit(), 0,
jur_FinalSet, 0, jur_FSet, [], 0, 0, 0, ["$matches", $rt_wrapFunction3(jur_FinalSet_matches)],
jur_JointSet, 0, jur_AbstractSet, [], 0, 0, 0, 0,
jur_SingleSet, 0, jur_JointSet, [], 0, 0, 0, 0,
ju_Collections, 0, jl_Object, [], 17, 0, 0, 0,
jl_IllegalArgumentException, "IllegalArgumentException", 3, jl_RuntimeException, [], 1, 0, 0, 0,
jl_NumberFormatException, "NumberFormatException", 3, jl_IllegalArgumentException, [], 1, 0, 0, 0,
jur_SpecialToken, 0, jl_Object, [], 1024, 0, 0, 0,
jur_AbstractCharClass, 0, jur_SpecialToken, [], 1024, 0, 0, 0,
jur_CharClass$BitSetCharClass, 0, jur_AbstractCharClass, [], 0, 0, 0, 0,
ju_BitSet, 0, jl_Object, [jl_Cloneable, ji_Serializable], 1, 0, 0, 0,
jur_CharClass, 0, jur_AbstractCharClass, [], 0, 0, 0, 0,
jur_LeafSet, 0, jur_AbstractSet, [], 1024, 0, 0, ["$matches", $rt_wrapFunction3(jur_LeafSet_matches)],
jur_RangeSet, 0, jur_LeafSet, [], 0, 0, 0, ["$accepts", $rt_wrapFunction3(jur_RangeSet_accepts)],
ju_Arrays, 0, jl_Object, [], 1, 0, 0, 0,
jur_Matcher$1, "Matcher$1", 2, jl_Object, [], 0, 0, 0, ["$toString", $rt_wrapFunction0(jur_Matcher$1_toString)],
jnc_Charset, 0, jl_Object, [jl_Comparable], 1025, 0, 0, 0,
jl_ArrayIndexOutOfBoundsException, "ArrayIndexOutOfBoundsException", 3, jl_IndexOutOfBoundsException, [], 1, 0, 0, 0,
jur_AbstractLineTerminator, 0, jl_Object, [], 1024, 0, 0, 0,
jur_DotSet, 0, jur_LeafSet, [], 16, 0, 0, ["$accepts", $rt_wrapFunction3(jur_DotSet_accepts)],
jl_NullPointerException, "NullPointerException", 3, jl_RuntimeException, [], 1, 0, 0, 0,
ju_Set, 0, jl_Object, [ju_Collection], 1537, 0, 0, 0,
ju_AbstractSet, 0, ju_AbstractCollection, [ju_Set], 1025, 0, 0, 0,
ju_TemplateCollections$AbstractImmutableSet, 0, ju_AbstractSet, [], 1024, 0, 0, 0,
ju_Collections$1, 0, ju_TemplateCollections$AbstractImmutableSet, [], 0, 0, 0, 0,
ju_TemplateCollections$AbstractImmutableMap, 0, ju_AbstractMap, [], 1024, 0, 0, 0]);
$rt_metadata([ju_Collections$2, 0, ju_TemplateCollections$AbstractImmutableMap, [], 0, 0, 0, 0,
ju_TemplateCollections$AbstractImmutableList, 0, ju_AbstractList, [ju_RandomAccess], 1024, 0, 0, 0,
ju_Collections$3, 0, ju_TemplateCollections$AbstractImmutableList, [], 0, 0, 0, 0,
ju_Iterator, 0, jl_Object, [], 1537, 0, 0, 0,
ju_Collections$4, 0, jl_Object, [ju_Iterator], 0, 0, 0, 0,
ju_ListIterator, 0, jl_Object, [ju_Iterator], 1537, 0, 0, 0,
ju_Collections$5, 0, jl_Object, [ju_ListIterator], 0, 0, 0, 0,
ju_Collections$_clinit_$lambda$_59_0, 0, jl_Object, [ju_Comparator], 1, 0, 0, 0,
jl_NegativeArraySizeException, "NegativeArraySizeException", 3, jl_RuntimeException, [], 1, 0, 0, 0,
jl_ArrayStoreException, "ArrayStoreException", 3, jl_RuntimeException, [], 1, 0, 0, 0,
jur_AbstractLineTerminator$1, 0, jur_AbstractLineTerminator, [], 0, 0, 0, ["$isLineTerminator", $rt_wrapFunction1(jur_AbstractLineTerminator$1_isLineTerminator)],
jur_AbstractLineTerminator$2, 0, jur_AbstractLineTerminator, [], 0, 0, 0, ["$isLineTerminator", $rt_wrapFunction1(jur_AbstractLineTerminator$2_isLineTerminator)],
jur_FSet$PossessiveFSet, 0, jur_AbstractSet, [], 0, 0, 0, 0,
jur_AbstractCharClass$PredefinedCharacterClasses, 0, jl_Object, [], 16, 0, 0, 0,
otciu_UnicodeHelper$Range, "UnicodeHelper$Range", 8, jl_Object, [], 1, 0, 0, 0,
otpp_ResourceAccessor, 0, jl_Object, [], 16, 0, 0, 0,
otciu_UnicodeHelper, 0, jl_Object, [], 17, 0, 0, 0,
jur_AbstractCharClass$LazyCharClass, 0, jl_Object, [], 1024, 0, 0, 0,
jur_AbstractCharClass$LazySpace, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyDigit, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyLower, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyUpper, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyASCII, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyAlpha, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyAlnum, 0, jur_AbstractCharClass$LazyAlpha, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyPunct, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyGraph, 0, jur_AbstractCharClass$LazyAlnum, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyPrint, 0, jur_AbstractCharClass$LazyGraph, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyBlank, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyCntrl, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyXDigit, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaLowerCase, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaUpperCase, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaWhitespace, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaMirrored, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaDefined, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaDigit, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaIdentifierIgnorable, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaISOControl, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaJavaIdentifierPart, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaJavaIdentifierStart, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaLetter, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaLetterOrDigit, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaSpaceChar, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaTitleCase, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaUnicodeIdentifierPart, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyJavaUnicodeIdentifierStart, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyWord, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyNonWord, 0, jur_AbstractCharClass$LazyWord, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyNonSpace, 0, jur_AbstractCharClass$LazySpace, [], 0, 0, 0, 0]);
$rt_metadata([jur_AbstractCharClass$LazyNonDigit, 0, jur_AbstractCharClass$LazyDigit, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyRange, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazySpecialsBlock, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyCategory, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jur_AbstractCharClass$LazyCategoryScope, 0, jur_AbstractCharClass$LazyCharClass, [], 0, 0, 0, 0,
jl_Boolean, "Boolean", 3, jl_Object, [ji_Serializable, jl_Comparable], 1, 0, 0, ["$toString", $rt_wrapFunction0(jl_Boolean_toString)],
ju_Map$Entry, 0, jl_Object, [], 1537, 0, 0, 0,
ju_MapEntry, 0, jl_Object, [ju_Map$Entry, jl_Cloneable], 0, 0, 0, 0,
ju_HashMap$1, 0, ju_AbstractSet, [], 0, 0, 0, 0,
ji_IOException, 0, jl_Exception, [], 1, 0, 0, 0,
ju_HashMap$HashEntry, 0, ju_MapEntry, [], 0, 0, 0, 0,
jl_IllegalStateException, "IllegalStateException", 3, jl_RuntimeException, [], 1, 0, 0, 0,
ju_HashMap$AbstractMapIterator, 0, jl_Object, [], 0, 0, 0, 0,
ju_HashMap$KeyIterator, 0, ju_HashMap$AbstractMapIterator, [ju_Iterator], 0, 0, 0, 0,
ju_AbstractList$1, 0, jl_Object, [ju_Iterator], 0, 0, 0, 0,
ju_NoSuchElementException, "NoSuchElementException", 1, jl_RuntimeException, [], 1, 0, 0, 0,
ju_ConcurrentModificationException, "ConcurrentModificationException", 1, jl_RuntimeException, [], 1, 0, 0, 0,
jl_Double, 0, jl_Number, [jl_Comparable], 1, 0, 0, 0,
jl_AbstractStringBuilder$Constants, 0, jl_Object, [], 0, 0, 0, 0,
otcit_DoubleAnalyzer, 0, jl_Object, [], 17, 0, 0, 0,
otcit_DoubleAnalyzer$Result, 0, jl_Object, [], 1, 0, 0, 0,
jl_Long, 0, jl_Number, [jl_Comparable], 1, 0, 0, 0,
otcit_FloatAnalyzer$Result, 0, jl_Object, [], 1, 0, 0, 0]);
let $rt_booleanArrayCls = $rt_arraycls($rt_booleancls),
$rt_charArrayCls = $rt_arraycls($rt_charcls),
$rt_byteArrayCls = $rt_arraycls($rt_bytecls),
$rt_shortArrayCls = $rt_arraycls($rt_shortcls),
$rt_intArrayCls = $rt_arraycls($rt_intcls),
$rt_longArrayCls = $rt_arraycls($rt_longcls);
$rt_stringPool(["0", "null", "", "[L", "String contains invalid digits: ", "String contains digits out of radix ", ": ", "The value is too big for integer type", "The value is too big for int type: ", "Illegal radix: ", "String is empty", "String is null", "true", "false", "\tat ", "Caused by: ", "Assertion failed", "UH OH... I don\'t think it\'s solvable, but trying anyway...", " OH NOOOOOOOOOOOO!!!!! ", "    nope, couldn\'t do it. Told ya so.", "solve called on unsolvable puzzle", "\\s", "$0\n", "    HEY: you made my program core dump. I hate that!",
"    HEY: I thought that puzzle was unsolvable but then I solved it (I think).", "    There\'s a bug in my program.  I hate that.", "    If you would be so kind, please report this bug", "    to Don Hatch <hatch@plunk.org>", "    and please include the following string in your message:", "    Thank you so much!!", "Programmer is not very bright :-(", "isSolvable called on a ", "^", " puzzle, only implemented for lengths n <= 3.  How the hell should I know?  What do you think I am, a supergenius?", "isSolvable called on insane puzzle",
"solve called on a ", " puzzle, only implemented for lengths n <= 3.  What do you think I am, a supergenius?", "solve called on insane puzzle", "......................................................", "\t\u000e !", "\u0000\u0002\u0000\u0002\u0000\u0000\u0002\u0000\u0002\u0000", "\\s+", "newPuzzle(n=", ", d=", ") called-- yeah, right.", "    nNonSpacesExpected = ", "    nonSpaces = ", "expected ", " non-spaces, got ", "    in puzzleFromString", "        nColors = ", "        d = ", "        n = ", "ERROR: this is a no good puzzle state! n=",
", but color counts are not all n^(d-1)=", "nNonSpaces = ", ", d = ", ", n = ", " in puzzleFromString", "odd number of colors ", "Couldn\'t find face with color \'", "\'!", "internal error: PuzzleIO::movesToString called on a move that moves the first cubie!", ":", " ", "Either src or dest is null", "{ ", "->", ", ", " }", "[ ", ",", " ]", "{", "}", "in makeSoDoesntMoveFirstCubie", "    moves = ", "        YES it included cubie 0", "        NO it did not include cubie 0", "        iMove = ", "        moves = ",
"        movesOut = ", "        worldAxesInCubie0Space = ", "        worldSignsInCubie0Space = ", "            ", " -> (cubie0)", ", (world)", "                 -> (world to cubie0)", "    movesOut = ", "out makeSoDoesntMoveFirstCubie", "in SolveStuff.solve", "    It\'s odd, applying one twist to fix parity...", "    It\'s even               ", "                 ", " secs", "    Positioning ", "-sticker cubies...", "   + ", " = ", " moves", "  + ", "        applying...", "        done.", "                          + ",
"    Orienting ", "     + ", "-sticker cubies... NOT!", "    solution =", "out SolveStuff.solve", "    in position_", "sticker_cubies", "        cycles=", "        tricycles=", "        in cycle_3_", "            solution = ", "        out cycle_3_", "        solution = ", "    out position_", "            in cycle_L_of_", "                Lcycle=", "                solution = ", "            out cycle_L_of_", "                in cycle_L_of_", "slabs", "                out cycle_L_of_", "                 in take_tricycle_to_L_of_",
"                    tricycle = ", "                    A = ", "                    B = ", "                    C = ", "                    solution = ", "                 out take_tricycle_to_L_of_", "                    in find_rotation_sequence_taking_these_coords_to_those_coords", "                        theseCoords = ", "                        thoseCoords = ", "                        first pass", "                        second pass", "                            ", " twice", "                        ",
" is still not right", "                        Trying trick #1", "                        Trying trick #2", "                        Trying trick #3", "theseCoords = ", " can\'t be rotated to thoseCoords = ", " (inside out!)", "                    out find_rotation_sequence_taking_these_coords_to_those_coords (returning null because it\'s inside out)", "                        solution = ", "                    out find_rotation_sequence_taking_these_coords_to_those_coords", "                                theseCoords = ",
"                                thoseCoords = ", "                                happy = ", "                                antihappy = ", "                            happy[", "] = ", "                            antihappy[", "                            picky = ", "    in orient_", "        flipPairs=", "        twirlPairs=", "    out orient_", "        in flip_two_noncorner_cubies", "            A = ", ", B = ", "        out flip_two_noncorner_cubies", "          in flip_two_canonical_", "              a = ",
", b = ", "              aCenter = ", ", bCenter = ", "              base case shape I -- flipping two edges on the 3^4 puzzle", "                Iface = ", "-", "+", "                Uface = ", "                Fface = ", "                Rface = ", "              base case shape /", "              non-base case shape ", "I", "/", "              after changing I to /: b = ", "              solution = ", "          out flip_two_canonical_", "            in flip_I_of_2sticker_cubies", "                ItoFlip=",
"            out flip_I_of_2sticker_cubies", "                in take_two_", "sticker_cubies_to_I", "                out take_two_", "        in twirl_two_corner_cubies", "            a = ", "        out twirl_two_corner_cubies", "            in twirl_two_canonical_corner_kslabs_COORDS", "                a = ", "                base case: twirl-two-corners on rubik\'s cube", "            out twirl_two_canonical_corner_kslabs_COORDS", "            in flatten_flipPair_or_twirlPair", "                A = ", "                AcubieCenter = ",
", BcubieCenter = ", "                applying moves so far to bring together into I", "                AlegsSum = ", ", BlegsSum = ", "                legs already pointed to each other", "                    legs DID NOT already point to each other", "                    letting A choose first", "                    letting B choose first", "                BfaceAxis = ", ", BfaceSign = ", "                AlegAxis = ", ", AlegSign = ", "                BlegAxis = ", ", BlegSign = ", "                to align legs = ",
"                applying final flattening twist sequence to B without moving its center", "                flattened A = ", ", flattened B = ", "                applying final final correcting twist sequence to B without moving its center", ", flattened and corrected B = ", "            out flatten_flipPair_or_twirlPair", "    puzzleState is not positioned up to ", "-sticker cubies: found a ", "-sticker cubie that\'s in the wrong position: found ", " at ", "    in is_oriented_up_to(", ")", "    puzzleState is not oriented up to ",
"-sticker cubie that\'s oriented wrong: found ", "    out is_oriented_up_to(", ") (returning true)", ") (n==1 so returning true early)", "in isSolvable", "    Figuring out where cubies want to be... ", "done.", "    Checking for inside-outedness of corner cubies... ", " corners inside-out", ".", "!", "    Checking permutation parity on ", "-sticker cubies... ", "odd; applying one twist", "even.", "twirl", "flip", "odd!", "    Checking ", " parity on ", "nonzero mod 3!", "zero mod 3.", "not necessary (d>=5)",
" NOT (it\'s pointless)", "    Puzzle is solvable.", "    Puzzle is NOT solvable.", "out isSolvable", "\n", "(this Collection)", "[]", "Lower", "Upper", "ASCII", "Alpha", "Digit", "Alnum", "Punct", "Graph", "Print", "Blank", "Cntrl", "XDigit", "javaLowerCase", "javaUpperCase", "javaWhitespace", "javaMirrored", "javaDefined", "javaDigit", "javaIdentifierIgnorable", "javaISOControl", "javaJavaIdentifierPart", "javaJavaIdentifierStart", "javaLetter", "javaLetterOrDigit", "javaSpaceChar", "javaTitleCase", "javaUnicodeIdentifierPart",
"javaUnicodeIdentifierStart", "Space", "w", "W", "s", "S", "d", "D", "BasicLatin", "Latin-1Supplement", "LatinExtended-A", "LatinExtended-B", "IPAExtensions", "SpacingModifierLetters", "CombiningDiacriticalMarks", "Greek", "Cyrillic", "CyrillicSupplement", "Armenian", "Hebrew", "Arabic", "Syriac", "ArabicSupplement", "Thaana", "Devanagari", "Bengali", "Gurmukhi", "Gujarati", "Oriya", "Tamil", "Telugu", "Kannada", "Malayalam", "Sinhala", "Thai", "Lao", "Tibetan", "Myanmar", "Georgian", "HangulJamo", "Ethiopic",
"EthiopicSupplement", "Cherokee", "UnifiedCanadianAboriginalSyllabics", "Ogham", "Runic", "Tagalog", "Hanunoo", "Buhid", "Tagbanwa", "Khmer", "Mongolian", "Limbu", "TaiLe", "NewTaiLue", "KhmerSymbols", "Buginese", "PhoneticExtensions", "PhoneticExtensionsSupplement", "CombiningDiacriticalMarksSupplement", "LatinExtendedAdditional", "GreekExtended", "GeneralPunctuation", "SuperscriptsandSubscripts", "CurrencySymbols", "CombiningMarksforSymbols", "LetterlikeSymbols", "NumberForms", "Arrows", "MathematicalOperators",
"MiscellaneousTechnical", "ControlPictures", "OpticalCharacterRecognition", "EnclosedAlphanumerics", "BoxDrawing", "BlockElements", "GeometricShapes", "MiscellaneousSymbols", "Dingbats", "MiscellaneousMathematicalSymbols-A", "SupplementalArrows-A", "BraillePatterns", "SupplementalArrows-B", "MiscellaneousMathematicalSymbols-B", "SupplementalMathematicalOperators", "MiscellaneousSymbolsandArrows", "Glagolitic", "Coptic", "GeorgianSupplement", "Tifinagh", "EthiopicExtended", "SupplementalPunctuation", "CJKRadicalsSupplement",
"KangxiRadicals", "IdeographicDescriptionCharacters", "CJKSymbolsandPunctuation", "Hiragana", "Katakana", "Bopomofo", "HangulCompatibilityJamo", "Kanbun", "BopomofoExtended", "CJKStrokes", "KatakanaPhoneticExtensions", "EnclosedCJKLettersandMonths", "CJKCompatibility", "CJKUnifiedIdeographsExtensionA", "YijingHexagramSymbols", "CJKUnifiedIdeographs", "YiSyllables", "YiRadicals", "ModifierToneLetters", "SylotiNagri", "HangulSyllables", "HighSurrogates", "HighPrivateUseSurrogates", "LowSurrogates", "PrivateUseArea",
"CJKCompatibilityIdeographs", "AlphabeticPresentationForms", "ArabicPresentationForms-A", "VariationSelectors", "VerticalForms", "CombiningHalfMarks", "CJKCompatibilityForms", "SmallFormVariants", "ArabicPresentationForms-B", "HalfwidthandFullwidthForms", "all", "Specials", "Cn", "IsL", "Lu", "Ll", "Lt", "Lm", "Lo", "IsM", "Mn", "Me", "Mc", "N", "Nd", "Nl", "No", "IsZ", "Zs", "Zl", "Zp", "IsC", "Cc", "Cf", "Co", "Cs", "IsP", "Pd", "Ps", "Pe", "Pc", "Po", "IsS", "Sm", "Sc", "Sk", "So", "Pi", "Pf"]);
jl_String.prototype.toString = function() {
    return $rt_ustr(this);
};
jl_String.prototype.valueOf = jl_String.prototype.toString;
jl_Object.prototype.toString = function() {
    return $rt_ustr(jl_Object_toString(this));
};
jl_Object.prototype.__teavm_class__ = function() {
    return $dbg_class(this);
};
let $rt_jso_marker = Symbol('jsoClass');
(() => {
    let c;
})();
let $rt_export_function_172 = $rt_exportStaticMethod(csm_NdSolve_solveMoves$exported$0),
$rt_export_function_173 = $rt_exportStaticMethod(csm_NdSolve_solvedState$exported$1);
export { $rt_export_function_172 as solveMoves, $rt_export_function_173 as solvedState };
