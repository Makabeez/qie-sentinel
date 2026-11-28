set -e
export PATH=$HOME/.foundry/bin:$PATH
cd "$(dirname "$0")/../.."
pkill anvil || true; sleep 1
(anvil --chain-id 1990 --port 8599 >/tmp/anvil.log 2>&1 &) ; sleep 2
R=http://127.0.0.1:8599; PK=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
cast rpc anvil_setCode 0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5 "$(forge inspect MockQUSDC deployedBytecode)" --rpc-url $R >/dev/null
F=$(forge create src/SentinelFactoryV37.sol:SentinelFactoryV37 --rpc-url $R --private-key $PK --broadcast --constructor-args 0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5 2>/dev/null | awk '/Deployed to/{print $3}')
cast rpc anvil_setCode 0x12eF30687F3640473ff1473dB98532c8Ce3F0BC9 "$(cast code $F --rpc-url $R)" --rpc-url $R >/dev/null
cast send 0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5 "mint(address,uint256)" 0x70997970c51812dc3a010c7d01b50e0d17dc79c8 5000000 --rpc-url $R --private-key $PK >/dev/null
